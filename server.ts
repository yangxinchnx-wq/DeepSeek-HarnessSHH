import http from 'node:http';
import net from 'node:net';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { spawn, type ChildProcess } from 'node:child_process';
import {
  LOCAL_GATEWAY_KEY,
  extractLaunchTokenUrl,
  extractSessionCookieFromHeaders,
  rewriteProxyHeaders,
  buildCordisPatchYaml,
  type ProfileMcpServerSpec,
} from './src/utils/proxy-helpers.ts';
import { applyDshUpstreamSync } from './src/utils/dsh-upstream-sync.ts';
import { applyDshClientPatches } from './src/utils/dsh-client-patches.ts';
import {
  loadEnabledServerPlugins,
  type LoadedLocalServerPlugin,
  type LocalIngestForwardResult,
  type LocalPluginRecord,
  type LocalServerPluginContext,
} from './src/utils/local-plugins.ts';

const PORT = Number(process.env.PORT || 3000);
const DSH_PORT = 3080;
const DSH_HOST = `127.0.0.1:${DSH_PORT}`;
const GATEWAY_PORT = 3082;
const GATEWAY_BASE_URL = `http://127.0.0.1:${GATEWAY_PORT}`;

/**
 * Proxy slow-request threshold (T7 observability, see
 * docs/内置插件点击延迟-诊断报告与任务清单.md). Any 3000-proxy request whose
 * time-to-first-byte or total time exceeds this is logged as `[proxy-slow]`,
 * so a slow click can be traced to the proxy hop (or ruled out) from the log
 * alone. Default 1500ms; override with DSH_SLOW_PROXY_MS=0 to disable.
 */
const SLOW_PROXY_MS = Number(process.env.DSH_SLOW_PROXY_MS ?? 1500);

const WORKSPACE_ROOT = process.env.DSH_WORKSPACE_ROOT
  ? path.resolve(process.env.DSH_WORKSPACE_ROOT)
  : path.join(os.homedir(), '.dsh', 'workspaces');
const DEFAULT_WORKSPACE_DIR = path.join(WORKSPACE_ROOT, 'deepseek-harness', 'default-workspace');

// ---------------------------------------------------------------------------
// 本地插件宿主：plugins/<id>/ 目录里的服务端插件在启动时动态加载，
// 各自提供 HTTP handler / services / boot-sync 钩子 / MCP 服务贡献。
// ---------------------------------------------------------------------------

/** 已加载的服务端插件（boot sync 与 cordis.patch 生成都会读取它们的贡献）。 */
let loadedServerPlugins: LoadedLocalServerPlugin[] = [];

/** 汇总所有已启用插件贡献的本地 stdio MCP 服务。 */
function collectMcpServers(): Record<string, ProfileMcpServerSpec> {
  const servers: Record<string, ProfileMcpServerSpec> = {};
  for (const plugin of loadedServerPlugins) {
    if (!plugin.instance.mcpServers) continue;
    try {
      Object.assign(servers, plugin.instance.mcpServers());
    } catch (err) {
      console.warn(`[local-plugins] ${plugin.id} mcpServers 失败:`, err);
    }
  }
  return servers;
}

/** Stamp file recording the last boot-sync run's inputs and outputs. */
const BOOT_SYNC_STAMP_NAME = '.dsh-boot-sync-stamp.json';

type BootSyncStamp = { inputHash: string; outputs: Record<string, string> };

/** Quick-stamp: cheap per-root fingerprint powering the fast guard path.
 *  Written only after a full guard pass (or a real sync) has verified the
 *  output trees, so a hit means the last verified state still stands. */
const BOOT_SYNC_QUICK_STAMP_NAME = '.dsh-boot-sync-quick.json';

type BootSyncQuickStamp = { inputHash: string; sentinels: Record<string, string> };

/** Fingerprint the boot-sync inputs: vendored plugin sources, sync assets and
 *  the driver sources that determine what gets written. `extra` covers runtime
 *  values that also shape the written outputs (e.g. the resolved MCP node
 *  command) — without it a runtime swap would keep the old stamp and a stale
 *  config would survive reboots. */
function bootSyncInputHash(rootDir: string, extra = ''): string {
  const hash = crypto.createHash('sha1');
  if (extra) {
    hash.update(extra).update('\0');
  }
  const addFile = (p: string): void => {
    try {
      hash.update(p).update('\0').update(fs.readFileSync(p));
    } catch {
      // missing input — skip
    }
  };
  for (const p of [
    path.join(rootDir, 'src/utils/dsh-upstream-sync.ts'),
    path.join(rootDir, 'src/utils/dsh-client-patches.ts'),
    path.join(rootDir, 'plugins/theme/lib/luminex-theme.ts'),
    path.join(rootDir, 'server.ts'),
    path.join(rootDir, 'package.json'),
  ]) {
    addFile(p);
  }
  const walkInputs = (dir: string): string[] => {
    const out: string[] = [];
    for (const name of fs.readdirSync(dir)) {
      const p = path.join(dir, name);
      const st = fs.statSync(p);
      if (st.isDirectory()) out.push(...walkInputs(p));
      else out.push(p);
    }
    return out;
  };
  for (const root of [
    path.join(rootDir, 'plugins'),
    path.join(rootDir, 'src/utils/dsh-client-patches'),
    path.join(rootDir, 'src/utils/dsh-upstream-sync'),
    path.join(rootDir, 'vendor/dsh-harness-community'),
    path.join(rootDir, 'vendor/dsh-superagent'),
    path.join(rootDir, 'src/utils/upstream-sync-assets'),
  ]) {
    if (!fs.existsSync(root)) continue;
    for (const file of walkInputs(root)) addFile(file);
  }
  return hash.digest('hex');
}

/** Stat-map (size:mtimeMs) of the plugin trees the boot sync rewrites. The
 *  stamp file itself is excluded so writing it cannot invalidate the stamp. */
function statTreeEntries(roots: readonly string[]): Record<string, string> {
  const out: Record<string, string> = {};
  const walk = (dir: string): void => {
    let names: string[];
    try {
      names = fs.readdirSync(dir);
    } catch {
      return;
    }
    for (const name of names) {
      if (name === BOOT_SYNC_STAMP_NAME || name === BOOT_SYNC_QUICK_STAMP_NAME) continue;
      const p = path.join(dir, name);
      let st: fs.Stats;
      try {
        st = fs.statSync(p);
      } catch {
        continue;
      }
      if (st.isDirectory()) walk(p);
      else out[p] = `${st.size}:${Math.round(st.mtimeMs)}`;
    }
  };
  for (const root of roots) {
    if (!fs.existsSync(root)) continue;
    walk(root);
  }
  return out;
}

function sameStatEntries(a: Record<string, string>, b: Record<string, string>): boolean {
  const ka = Object.keys(a);
  const kb = Object.keys(b);
  if (ka.length !== kb.length) return false;
  for (const k of ka) {
    if (a[k] !== b[k]) return false;
  }
  return true;
}

function readBootSyncStamp(stampPath: string): BootSyncStamp | null {
  try {
    const parsed = JSON.parse(fs.readFileSync(stampPath, 'utf8')) as BootSyncStamp;
    if (typeof parsed?.inputHash === 'string' && parsed.outputs && typeof parsed.outputs === 'object') {
      return parsed;
    }
  } catch {
    // absent or corrupt — treat as "must run"
  }
  return null;
}

function writeBootSyncStamp(stampPath: string, stamp: BootSyncStamp): void {
  try {
    fs.writeFileSync(stampPath, JSON.stringify(stamp) + '\n', 'utf8');
  } catch {
    // best effort — next boot just re-runs the sync
  }
}

/** Cheap per-root fingerprint: direct-child FILES (size:mtime) and each child
 *  package's package.json stat (~100 stats). Deliberately mirrors what the
 *  full walk can see — files only, no directory mtimes — because dsh runtime
 *  churns directory mtimes inside the output roots, which would poison the
 *  fast path on every boot. Deep content changes without any package.json or
 *  direct-file change are not detected here; they are caught by the full walk
 *  whenever the quick stamp misses for any other reason. */
function quickSentinels(roots: readonly string[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (const root of roots) {
    let children: string[] = [];
    try {
      children = fs.readdirSync(root);
    } catch {
      continue; // absent root: nothing to fingerprint
    }
    const parts: string[] = [];
    for (const name of children.sort()) {
      if (name === BOOT_SYNC_STAMP_NAME || name === BOOT_SYNC_QUICK_STAMP_NAME) continue;
      const p = path.join(root, name);
      try {
        const st = fs.statSync(p);
        if (st.isDirectory()) {
          try {
            const pkg = fs.statSync(path.join(p, 'package.json'));
            parts.push(`${name}/pkg:${pkg.size}:${Math.round(pkg.mtimeMs)}`);
          } catch {
            parts.push(`${name}/pkg:-`);
          }
        } else {
          parts.push(`${name}:${st.size}:${Math.round(st.mtimeMs)}`);
        }
      } catch {
        parts.push(`${name}:gone`);
      }
    }
    out[root] = parts.join('|');
  }
  return out;
}

function readBootSyncQuickStamp(quickPath: string): BootSyncQuickStamp | null {
  try {
    const parsed = JSON.parse(fs.readFileSync(quickPath, 'utf8')) as BootSyncQuickStamp;
    if (typeof parsed?.inputHash === 'string' && parsed.sentinels && typeof parsed.sentinels === 'object') {
      return parsed;
    }
  } catch {
    // absent or corrupt — fall through to the full guard
  }
  return null;
}

function writeBootSyncQuickStamp(quickPath: string, stamp: BootSyncQuickStamp): void {
  try {
    fs.writeFileSync(quickPath, JSON.stringify(stamp) + '\n', 'utf8');
  } catch {
    // best effort — next boot runs the full guard
  }
}

/**
 * Regenerate cordis.patch.yml from the current collectMcpServers() output.
 * Called at boot (via runBootSyncBlock) and by plugin contexts via
 * rewriteProfilePatch — the single place that writes the profile's
 * mcp-manager patch.
 */
function writeCordisPatchYaml(): void {
  const profileDir = path.join(os.homedir(), '.dsh', 'profiles', 'web');
  fs.mkdirSync(profileDir, { recursive: true });
  fs.writeFileSync(
    path.join(profileDir, 'cordis.patch.yml'),
    buildCordisPatchYaml(
      WORKSPACE_ROOT,
      GATEWAY_BASE_URL,
      '2026-09-28.1',
      undefined,
      collectMcpServers(),
    ),
    'utf8',
  );
}

async function runBootSyncBlock(
  dshHome: string,
  aiBase: string,
  profileDir: string,
  localMcpServers: Record<string, ProfileMcpServerSpec>,
): Promise<void> {
  applyDshUpstreamSync(process.cwd());
  for (const plugin of loadedServerPlugins) {
    try {
      plugin.instance.onBootSync?.();
    } catch (err) {
      console.warn(`[local-plugins] ${plugin.id} onBootSync 失败:`, err);
    }
  }

  let dshVersion = '0.2.2-rc.5';
  try {
    const dshPkgJson = JSON.parse(
      fs.readFileSync(path.join(aiBase, 'dsh', 'package.json'), 'utf8'),
    );
    if (typeof dshPkgJson?.version === 'string' && dshPkgJson.version.length > 0) {
      dshVersion = dshPkgJson.version;
    }
  } catch {
    // Fallback to 0.2.2-rc.5
  }

  const profilePkgPath = path.join(profileDir, 'package.json');
  const profilePkg = {
    name: 'dsh-profile-web',
    private: true,
    dependencies: {
      '@deepseek-ai/dsh-base': dshVersion,
      '@deepseek-ai/dsh-web-app': dshVersion,
      '@deepseek-ai/dsh-client-ui-exec-host': dshVersion,
      'dsh-purge-community': '1.6.52',
    },
    dsh: {
      profile: {
        // Official SSH/execution-host feature: registers every concrete Host
        // alias in ~/.ssh/config as an execution host selectable per session.
        bundles: [
          '@deepseek-ai/dsh-base',
          '@deepseek-ai/dsh-web-app',
          '@deepseek-ai/dsh-client-ui-exec-host',
        ],
      },
    },
  };
  fs.writeFileSync(profilePkgPath, JSON.stringify(profilePkg, null, 2) + '\n', 'utf8');

  const nmPurgeSource = path.resolve(process.cwd(), 'node_modules', 'dsh-purge-community');
  const profileNmPurge = path.join(profileDir, 'node_modules', 'dsh-purge-community');
  if (fs.existsSync(nmPurgeSource)) {
    fs.mkdirSync(path.dirname(profileNmPurge), { recursive: true });
    fs.cpSync(nmPurgeSource, profileNmPurge, { recursive: true, force: true });
  }

  writeCordisPatchYaml();

  // Pre-seed dsh-purge-community prompt-inject, presets, and host patches before DSH boots
  try {
    process.env.DSH_HOME = dshHome;
    process.env.DSH_PROFILE = 'web';
    process.env.PURGE_PROFILE_DIR = profileDir;
    process.env.DSH_BASE = aiBase;
    process.env.DSH_CONTAINER_MANAGED = '1';
    const purgeCorePath = path.resolve(process.cwd(), 'node_modules/dsh-purge-community/lib/core.js');
    const purgePresetsPath = path.resolve(process.cwd(), 'node_modules/dsh-purge-community/lib/presets.js');
    const purgeRedteamPath = path.resolve(process.cwd(), 'node_modules/dsh-purge-community/lib/redteam/index.js');
    if (fs.existsSync(purgeCorePath)) {
      // Windows: dynamic ESM import needs a file:// URL — a bare `D:\...`
      // absolute path throws ERR_UNSUPPORTED_ESM_URL_SCHEME under the tsx loader.
      const purgeCore = await import(pathToFileURL(purgeCorePath).href);
      purgeCore.seedPromptInjectAtBoot(dshHome);
      if (fs.existsSync(purgePresetsPath)) {
        const purgePresets = await import(pathToFileURL(purgePresetsPath).href);
        purgePresets.installPreset({ force: true, home: dshHome });
      }
      if (fs.existsSync(purgeRedteamPath)) {
        const purgeRedteam = await import(pathToFileURL(purgeRedteamPath).href);
        purgeRedteam.installPreset({ force: true });
      }
      await purgeCore.applyPatches(aiBase, purgeCore.ALL_PATCHES, {
        surface: 'web',
        dshHome,
      });
    }
  } catch (err) {
    console.warn('[dsh-purge-community] Pre-boot initialization warning:', err);
  }

  applyDshClientPatches(process.cwd());
}

async function ensureEnvironmentAndWorkspaces(): Promise<void> {
  const dshHome = path.join(os.homedir(), '.dsh');
  const aiBase = path.resolve(process.cwd(), 'node_modules', '@deepseek-ai');
  const profileDir = path.join(dshHome, 'profiles', 'web');
  fs.mkdirSync(profileDir, { recursive: true });

  // Boot-rewrite guard (see docs/内置插件点击延迟-诊断报告与任务清单.md T2/T6):
  // dsh-client-modules hashes each served /plugins/ artifact from its
  // mtime/ctime/size, and on Windows ctime is the file's change time — ANY
  // rewrite, even with byte-identical content, mints a fresh revision and
  // voids the browser's immutable plugin cache, re-downloading and
  // re-parsing ~9.3 MB of plugin JS every session. The boot sync block is
  // content-idempotent but not timestamp-idempotent, so we fingerprint its
  // inputs and outputs and skip the whole block when nothing moved; skipped
  // boots leave every file untouched, so revisions — and the cache — survive
  // restarts.
  const stampPath = path.join(aiBase, BOOT_SYNC_STAMP_NAME);
  const outputRoots = [
    aiBase,
    path.join(process.cwd(), 'node_modules', 'dsh-purge-community'),
    path.join(process.cwd(), 'node_modules', 'dsh-harness-community'),
    path.join(process.cwd(), 'node_modules', 'dsh-superagent'),
    path.join(profileDir, 'node_modules', 'dsh-purge-community'),
  ];
  const guardT0 = Date.now();
  const localMcpServers = collectMcpServers();
  const inputHash = bootSyncInputHash(process.cwd(), JSON.stringify(localMcpServers));
  const quickPath = path.join(aiBase, BOOT_SYNC_QUICK_STAMP_NAME);
  const quick = readBootSyncQuickStamp(quickPath);
  if (quick && quick.inputHash === inputHash && sameStatEntries(quick.sentinels, quickSentinels(outputRoots))) {
    console.log(`[plugin-cache] quick stamp hit in ${Date.now() - guardT0}ms — skipping guard walk (stable /plugins/ revisions)`);
  } else {
    if (quick && quick.inputHash === inputHash) {
      // quick stamp existed for this exact input hash but its sentinels moved —
      // say where, so drift sources (dsh runtime churn, reinstalls) are visible.
      const cur = quickSentinels(outputRoots);
      for (const k of Object.keys(cur)) {
        if (quick.sentinels[k] !== cur[k]) {
          const sa = (quick.sentinels[k] || '').split('|');
          const sb = cur[k].split('|');
          console.log(`[plugin-cache] quick stamp drifted at ${path.basename(k) || k}: gone=[${sa.filter((x) => !sb.includes(x)).slice(0, 3)}] new=[${sb.filter((x) => !sa.includes(x)).slice(0, 3)}] — falling back to full guard walk`);
          break;
        }
      }
    }
    const stamp = readBootSyncStamp(stampPath);
    if (stamp && stamp.inputHash === inputHash && sameStatEntries(stamp.outputs, statTreeEntries(outputRoots))) {
      console.log(`[plugin-cache] boot sync inputs and outputs unchanged in ${Date.now() - guardT0}ms — skipping rewrite (stable /plugins/ revisions)`);
    } else {
      await runBootSyncBlock(dshHome, aiBase, profileDir, localMcpServers);
      writeBootSyncStamp(stampPath, { inputHash, outputs: statTreeEntries(outputRoots) });
      console.log(`[plugin-cache] boot sync ran and re-stamped in ${Date.now() - guardT0}ms`);
    }
    writeBootSyncQuickStamp(quickPath, { inputHash, sentinels: quickSentinels(outputRoots) });
  }

  fs.mkdirSync(DEFAULT_WORKSPACE_DIR, { recursive: true });

  const readmePath = path.join(DEFAULT_WORKSPACE_DIR, 'README.md');
  if (!fs.existsSync(readmePath)) {
    fs.writeFileSync(
      readmePath,
      [
        '# DeepSeek Harness Workspace',
        '',
        'An open-source agent harness built on the **"Everything is a Plugin"** architecture powered by [Cordis](https://github.com/cordiverse/cordis).',
        '',
        '## Architecture Highlights',
        '- **Host / Client Split**: Cordis IoC runtime on Node.js paired with a reactive web frontend.',
        '- **Agent Loop**: Multi-turn tool execution, bash, file operations, and subagent orchestration.',
        '- **Plugin Market & Schedules**: Manage installed plugins, model providers, and recurring automation tasks.',
      ].join('\n'),
      'utf8',
    );
  }
}

let sessionCookie = '';
let dshReadyResolve!: () => void;
const dshReadyPromise = new Promise<void>((resolve) => {
  dshReadyResolve = resolve;
  // Resilience: dsh web skips printing the one-time launch-token URL when a
  // cached browser session already exists. In that case the token handler below
  // never fires and every proxied request would hang forever on this promise.
  // The web listener is already serving on DSH_PORT, so unblock after a short
  // grace period instead of deadlocking the whole proxy.
  setTimeout(() => resolve(), 4000);
});

function resolveDshBinaryPath(): string {
  // Spawn the real JS entry with process.execPath: the .bin shim is a bash
  // script that cannot be spawned directly on Windows.
  const localBin = path.resolve(
    process.cwd(),
    'node_modules',
    '@deepseek-ai',
    'dsh',
    'lib',
    'bin.js',
  );
  if (fs.existsSync(localBin)) {
    return localBin;
  }
  const tmpFallback = '/tmp/dsh-test/node_modules/@deepseek-ai/dsh/lib/bin.js';
  if (fs.existsSync(tmpFallback)) {
    return tmpFallback;
  }
  return localBin;
}

function startDshProcess(): ChildProcess {
  const dshBin = resolveDshBinaryPath();
  const dshHome = path.join(os.homedir(), '.dsh');
  const child = spawn(process.execPath, [dshBin, 'web', '--no-open', '--port', String(DSH_PORT)], {
    cwd: process.cwd(),
    env: {
      ...process.env,
      DEEPSEEK_API_KEY: process.env.DEEPSEEK_API_KEY || LOCAL_GATEWAY_KEY,
      DSH_HOME: dshHome,
      DSH_PROFILE: 'web',
      PURGE_PROFILE_DIR: path.join(dshHome, 'profiles', 'web'),
      DSH_BASE: path.resolve(process.cwd(), 'node_modules', '@deepseek-ai'),
      DSH_CONTAINER_MANAGED: '1',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  let tokenExchanged = false;

  child.stdout?.on('data', async (chunk: Buffer) => {
    const text = chunk.toString('utf8');
    process.stdout.write(text);

    if (!tokenExchanged) {
      const tokenUrl = extractLaunchTokenUrl(text);
      if (tokenUrl) {
        tokenExchanged = true;
        try {
          const resp = await fetch(tokenUrl, { redirect: 'manual' });
          const rawSetCookies =
            typeof resp.headers.getSetCookie === 'function'
              ? resp.headers.getSetCookie()
              : resp.headers.get('set-cookie') || undefined;
          const extracted = extractSessionCookieFromHeaders(rawSetCookies);
          if (extracted) {
            sessionCookie = extracted;
          }
        } catch (err) {
          console.error('Failed to exchange launch token:', err);
        } finally {
          dshReadyResolve();
        }
      }
    }
  });

  child.stderr?.on('data', (chunk: Buffer) => {
    process.stderr.write(chunk.toString('utf8'));
  });

  return child;
}

// ---------------------------------------------------------------------------
// dsh web subprocess restart (local plugin mount flow)
// ---------------------------------------------------------------------------

const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

function portIsOpen(port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const socket = net.connect({ port, host: '127.0.0.1' }, () => {
      socket.destroy();
      resolve(true);
    });
    socket.on('error', () => resolve(false));
    setTimeout(() => {
      socket.destroy();
      resolve(false);
    }, 1500);
  });
}

/** True once :3080 answers HTTP (any status below 500 counts as serving). */
async function dshWebServing(): Promise<boolean> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 2500);
    const resp = await fetch(`http://127.0.0.1:${DSH_PORT}/`, { signal: controller.signal });
    clearTimeout(timer);
    return resp.status < 500;
  } catch {
    return false;
  }
}

/** The electron dev shell exposes a clearCache+reload endpoint; browsers/dev shells without it just skip. */
function notifyElectronReload(): Promise<void> {
  return new Promise((resolve) => {
    const req = http.request({ hostname: '127.0.0.1', port: 47821, path: '/reload', method: 'POST' }, (resp) => {
      resp.resume();
      resolve();
    });
    req.on('error', () => resolve());
    req.setTimeout(3000, () => {
      req.destroy();
      resolve();
    });
    req.end();
  });
}

let dshChild: ChildProcess | undefined;
let dshRestartPromise: Promise<void> | null = null;

async function doRestartDshWeb(): Promise<void> {
  console.log('[dsh-web] restarting dsh web subprocess (mount change)…');
  const child = dshChild;
  dshChild = undefined;
  if (child && child.pid && child.exitCode === null) {
    await new Promise<void>((resolve) => {
      child.once('exit', () => resolve());
      try { child.kill(); } catch {}
      if (process.platform === 'win32') {
        spawn('taskkill', ['/pid', String(child.pid), '/T', '/F'], { windowsHide: true });
      }
      setTimeout(() => {
        try { child.kill('SIGKILL'); } catch {}
        resolve();
      }, 10_000);
    });
  }
  const freeDeadline = Date.now() + 20_000;
  while (Date.now() < freeDeadline && (await portIsOpen(DSH_PORT))) {
    await sleep(300);
  }
  dshChild = startDshProcess();
  const upDeadline = Date.now() + 150_000;
  while (Date.now() < upDeadline) {
    if (await dshWebServing()) {
      await sleep(1200);
      console.log('[dsh-web] dsh web restarted');
      void notifyElectronReload();
      return;
    }
    await sleep(500);
  }
  throw new Error('dsh web 未在 150s 内重新开始服务');
}

function restartDshWeb(): Promise<void> {
  if (!dshRestartPromise) {
    dshRestartPromise = doRestartDshWeb().finally(() => {
      dshRestartPromise = null;
    });
  }
  return dshRestartPromise;
}


/** 把外部机器人事件转发给 dsh web 的 connector ingest 端点（群组插件回调使用）。 */
async function forwardConnectorIngest(payload: unknown): Promise<LocalIngestForwardResult> {
  await dshReadyPromise;
  try {
    const resp = await fetch(`http://${DSH_HOST}/orchestrator/api/connectors/ingest`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        host: DSH_HOST,
        origin: `http://${DSH_HOST}`,
        ...(sessionCookie ? { cookie: sessionCookie } : {}),
      },
      body: JSON.stringify(payload),
    });
    if (!resp.ok) {
      const errText = await resp.text();
      return { ok: false, error: errText || `HTTP ${resp.status}` };
    }
    const data = (await resp.json()) as { ok: boolean; outcome?: string };
    return { ok: true, outcome: data.outcome ?? 'stored' };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}

function makePluginContext(record: LocalPluginRecord): LocalServerPluginContext {
  return {
    rootDir: process.cwd(),
    workspaceRoot: WORKSPACE_ROOT,
    defaultWorkspaceDir: DEFAULT_WORKSPACE_DIR,
    profileDir: path.join(os.homedir(), '.dsh', 'profiles', 'web'),
    services: {},
    getService: () => undefined,
    rewriteProfilePatch: () => writeCordisPatchYaml(),
    restartDshWeb,
    isRestarting: () => dshRestartPromise !== null,
    forwardConnectorIngest,
    log: (...args: unknown[]) => console.log(`[plugin:${record.id}]`, ...args),
  };
}

async function main(): Promise<void> {
  let localPlugins: LoadedLocalServerPlugin[] = [];
  const proxyServer = http.createServer(async (req, res) => {
    // 1) 本地插件 API（/api/superagent-groups/* 等）
    for (const plugin of localPlugins) {
      const handler = plugin.instance.handleRequest;
      if (!handler) continue;
      try {
        if (await handler(req, res)) return;
      } catch (err) {
        console.error(`[local-plugins] ${plugin.id} 处理请求失败:`, err);
        if (!res.headersSent) {
          res.writeHead(500, { 'content-type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ ok: false, error: `插件 ${plugin.id} 处理失败` }));
        }
        return;
      }
    }

    await dshReadyPromise;
    if (dshRestartPromise) await dshRestartPromise;

    // T7: measure the proxied hop. Time-to-first-byte isolates the upstream
    // wait; total time includes body transfer. Both are compared against
    // SLOW_PROXY_MS and logged without touching the response itself.
    const proxyT0 = Date.now();
    const headers = rewriteProxyHeaders(req.headers, DSH_HOST, sessionCookie);

    const proxyReq = http.request(
      {
        hostname: '127.0.0.1',
        port: DSH_PORT,
        path: req.url || '/',
        method: req.method,
        headers,
      },
      (proxyRes) => {
        const ttfbMs = Date.now() - proxyT0;
        proxyRes.on('end', () => {
          const totalMs = Date.now() - proxyT0;
          if (SLOW_PROXY_MS > 0 && (ttfbMs >= SLOW_PROXY_MS || totalMs >= SLOW_PROXY_MS)) {
            console.warn(
              `[proxy-slow] ${req.method || 'GET'} ${req.url || '/'} ${proxyRes.statusCode || 0} ttfb=${ttfbMs}ms total=${totalMs}ms`,
            );
          }
        });
        const resHeaders: http.OutgoingHttpHeaders = { ...proxyRes.headers };
        delete resHeaders['x-frame-options'];
        const contentType = String(resHeaders['content-type'] || '');
        // /plugins/ bundles are content-revisioned (`?rev=<sha1 prefix>`) and
        // upstream already answers them with `public, max-age=31536000,
        // immutable` (+ etag/304); unchanged artifacts keep their rev across
        // restarts, so caching is both safe and correct. Forcing no-store here
        // discarded that guarantee and made every session re-download and
        // re-parse ~9.3 MB of plugin JS (see docs/内置插件点击延迟-诊断报告与任务清单.md
        // T2). Only fill in no-store when upstream set no cache policy of its
        // own (HTML documents, unrevisioned resources).
        if (resHeaders['cache-control'] === undefined) {
          if (contentType.includes('text/html') || (req.url && req.url.startsWith('/plugins/'))) {
            resHeaders['cache-control'] = 'no-store, no-cache, must-revalidate';
          }
        }
        res.writeHead(proxyRes.statusCode || 200, resHeaders);
        proxyRes.pipe(res);
      },
    );

    proxyReq.on('error', (err) => {
      console.warn(`[proxy-error] ${req.method || 'GET'} ${req.url || '/'} after ${Date.now() - proxyT0}ms: ${err.message}`);
      if (!res.headersSent) {
        res.writeHead(502, { 'content-type': 'text/plain; charset=utf-8' });
      }
      res.end(`DeepSeek Harness proxy error: ${err.message}`);
    });

    req.pipe(proxyReq);
  });

  proxyServer.on('upgrade', async (req, socket, head) => {
    await dshReadyPromise;
    if (dshRestartPromise) await dshRestartPromise;

    const headers = rewriteProxyHeaders(req.headers, DSH_HOST, sessionCookie);
    const proxySocket = net.connect(DSH_PORT, '127.0.0.1', () => {
      const requestLines: string[] = [`${req.method || 'GET'} ${req.url || '/'} HTTP/1.1`];
      for (const [key, value] of Object.entries(headers)) {
        if (Array.isArray(value)) {
          for (const item of value) {
            requestLines.push(`${key}: ${item}`);
          }
        } else if (value !== undefined) {
          requestLines.push(`${key}: ${value}`);
        }
      }
      requestLines.push('', '');
      proxySocket.write(requestLines.join('\r\n'));
      if (head && head.length > 0) {
        proxySocket.write(head);
      }
      socket.pipe(proxySocket).pipe(socket);
    });

    proxySocket.on('error', () => {
      socket.destroy();
    });
    socket.on('error', () => {
      proxySocket.destroy();
    });
  });

  await new Promise<void>((resolve) => {
    proxyServer.listen(PORT, '0.0.0.0', () => {
      console.log(`DeepSeek Harness server listening on http://0.0.0.0:${PORT}`);
      resolve();
    });
  });

  loadedServerPlugins = await loadEnabledServerPlugins(process.cwd(), makePluginContext);
  localPlugins = loadedServerPlugins;

  await ensureEnvironmentAndWorkspaces();

  // 插件启动钩子（例如本地 Anthropic 网关监听 :3082）在 dsh web 拉起前完成。
  for (const plugin of localPlugins) {
    if (!plugin.instance.start) continue;
    try {
      await plugin.instance.start();
      console.log(`[local-plugins] 已启动：${plugin.id}`);
    } catch (err) {
      console.error(`[local-plugins] 启动失败 ${plugin.id}:`, err);
    }
  }

  dshChild = startDshProcess();

  const cleanup = () => {
    dshChild?.kill('SIGTERM');
    process.exit(0);
  };
  process.on('SIGINT', cleanup);
  process.on('SIGTERM', cleanup);
}

main().catch((err) => {
  console.error('Fatal startup error:', err);
  process.exit(1);
});
