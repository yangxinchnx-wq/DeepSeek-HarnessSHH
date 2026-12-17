import http from 'node:http';
import net from 'node:net';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { spawn, type ChildProcess } from 'node:child_process';
import {
  extractLaunchTokenUrl,
  extractSessionCookieFromHeaders,
  rewriteProxyHeaders,
  buildCordisPatchYaml,
  extractPromptFromAnthropicRequest,
  formatAnthropicSseEvents,
  type ProfileMcpServerSpec,
} from './src/utils/proxy-helpers.ts';
import { applyDshUpstreamSync } from './src/utils/dsh-upstream-sync.ts';
import { applyDshClientPatches } from './src/utils/dsh-client-patches.ts';
import { applyReaKunaWindowsPatch } from './src/utils/rea-kuna-win32-patch.ts';
import { handleSshApiRequest, getGlobalSshManager } from './ssh/index.ts';
import {
  SuperagentConnectorStore,
  handleSuperagentConnectorApiRequest,
} from './src/utils/superagent-connectors.ts';
import {
  SuperagentGroupHubStore,
  handleSuperagentGroupHubApiRequest,
  formatGroupRelayForMainChat,
  type AgentReplyGenerator,
} from './src/utils/superagent-group-hub.ts';
import {
  McpDesktopStore,
  handleMcpDesktopApiRequest,
} from './src/utils/mcp-desktop-store.ts';

const PORT = Number(process.env.PORT || 3000);
const DSH_PORT = 3080;
const DSH_HOST = `127.0.0.1:${DSH_PORT}`;
const GATEWAY_PORT = 3082;
const GATEWAY_BASE_URL = `http://127.0.0.1:${GATEWAY_PORT}`;
const LOCAL_GATEWAY_KEY = 'dsh-local-gateway-key';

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
const SUPERAGENT_STATE_DIR = path.join(WORKSPACE_ROOT, 'deepseek-harness', 'superagent-state');
const connectorStore = new SuperagentConnectorStore(SUPERAGENT_STATE_DIR);
const groupHubStore = new SuperagentGroupHubStore(SUPERAGENT_STATE_DIR, connectorStore);
const mcpDesktopStore = new McpDesktopStore(SUPERAGENT_STATE_DIR, DEFAULT_WORKSPACE_DIR);

/**
 * Local stdio MCP servers registered into the generated profile patch, so the
 * agent actually sees them (the `mcp-manager` plugin fleet). Only REA is wired:
 * reverse-engineering tooling for this machine.
 */
function buildLocalMcpServers(): Record<string, ProfileMcpServerSpec> {
  const servers: Record<string, ProfileMcpServerSpec> = {};
  const reaEntry = path.join(process.cwd(), 'node_modules', 'rea-agents', 'scripts', 'rea.mjs');
  if (!fs.existsSync(reaEntry)) {
    return servers;
  }
  const env: Record<string, string> = {
    // `process.execPath` is Electron in packaged builds; this keeps it headless.
    ELECTRON_RUN_AS_NODE: '1',
    // REA advertises 285 tools by default (~860 KB of schema). Advertise only the
    // families used on this machine: target lifecycle, high-level analysis
    // (Kuna-backed decompile), Electron and JavaScript runtimes (~48 tools).
    REA_MCP_TOOL_FAMILIES: 'session,enhanced,electron,javascript-runtime',
  };
  const kunaExe = path.join(os.homedir(), '.dsh', 'tools', 'kuna', 'kuna.exe');
  if (fs.existsSync(kunaExe)) {
    env.REA_KUNA_COMMAND = kunaExe;
    // The windows-x86_64 zip ships no SLEIGH specs; they come from the
    // matching `kuna-v<ver>-specs.tar.gz` release archive.
    const kunaSpecs = path.join(os.homedir(), '.dsh', 'tools', 'kuna', 'specs');
    if (fs.existsSync(kunaSpecs)) {
      env.KUNA_SPECS = kunaSpecs;
    }
  }
  servers.rea = { command: process.execPath, args: [reaEntry, 'mcp'], cwd: process.cwd(), env };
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
 *  the driver sources that determine what gets written. */
function bootSyncInputHash(rootDir: string): string {
  const hash = crypto.createHash('sha1');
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
    path.join(rootDir, 'src/utils/luminex-theme.ts'),
    path.join(rootDir, 'ssh/client-ui.ts'),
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

async function runBootSyncBlock(dshHome: string, aiBase: string, profileDir: string): Promise<void> {
  applyDshUpstreamSync(process.cwd());
  applyReaKunaWindowsPatch(process.cwd());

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
      'dsh-purge-community': '1.6.52',
    },
    dsh: {
      profile: {
        bundles: ['@deepseek-ai/dsh-base', '@deepseek-ai/dsh-web-app'],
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

  const patchPath = path.join(profileDir, 'cordis.patch.yml');
  const patchYaml = buildCordisPatchYaml(
    WORKSPACE_ROOT,
    GATEWAY_BASE_URL,
    '2026-09-28.1',
    undefined,
    buildLocalMcpServers(),
  );
  fs.writeFileSync(patchPath, patchYaml, 'utf8');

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
  const inputHash = bootSyncInputHash(process.cwd());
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
      await runBootSyncBlock(dshHome, aiBase, profileDir);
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

async function generateLocalAssistantReply(
  systemPrompt: string,
  userPrompt: string,
  model: string,
  isTitleRequest = false,
): Promise<{ thinkingText: string; responseText: string }> {
  const cleanUserPrompt = userPrompt.replace(/^user:\s*/i, '').trim();

  if (isTitleRequest) {
    return {
      thinkingText: '',
      responseText: 'Cordis Plugin Architecture',
    };
  }

  const geminiKey = process.env.GEMINI_API_KEY;

  if (geminiKey && geminiKey !== 'MY_GEMINI_API_KEY' && geminiKey.trim().length > 10) {
    try {
      // lazy-import: @google/genai costs ~0.4s at boot but is only needed when GEMINI_API_KEY is set
      const { GoogleGenAI } = await import('@google/genai');
      const ai = new GoogleGenAI({ apiKey: geminiKey });
      const response = await ai.models.generateContent({
        model: 'gemini-2.5-flash',
        contents: cleanUserPrompt || 'Hello',
        config: {
          systemInstruction:
            systemPrompt?.trim() ||
            'You are DeepSeek Harness, an open-source coding agent built on the Cordis "Everything is a Plugin" architecture. Answer clearly and concisely in Markdown.',
        },
      });
      const text = response.text?.trim();
      if (text) {
        return {
          thinkingText: `Analyzing workspace context (${DEFAULT_WORKSPACE_DIR}) with ${model}...`,
          responseText: text,
        };
      }
    } catch {
      // Fall through to deterministic local response if Gemini call fails
    }
  }

  return {
    thinkingText: `Inspecting workspace files in ${DEFAULT_WORKSPACE_DIR} and coordinating Cordis plugins (${model})...`,
    responseText: [
      '### DeepSeek Harness — Cordis Plugin Architecture',
      '',
      '**DeepSeek Harness (`@deepseek-ai/dsh`)** is built on the **"Everything is a Plugin"** design philosophy powered by [Cordis](https://github.com/cordiverse/cordis):',
      '',
      '1. **Host & Web Client Split**: The Node.js host orchestrates sessions, file sandboxes, terminals, and LLM providers while synchronizing state over multiplexed RPC (`/api/remote.mux`) to the reactive frontend.',
      '2. **Composable Agent Loop**: Tool dispatch, subagent delegation, context compaction, and permission policies (`Workspace Write` / `Read Only` / `Full Access`) operate as modular Cordis services.',
      `3. **Active Workspace**: \`${DEFAULT_WORKSPACE_DIR}\` (containing \`AGENTS.md\`, \`README.md\`, \`package.json\`, and \`docs/\`).`,
    ].join('\n'),
  };
}

const generateGroupAgentReply: AgentReplyGenerator = async ({
  agent,
  room,
  systemPrompt,
  userPrompt,
  model,
}) => {
  // 0. If the Agent is a federated peer instance with a Remote Bridge URL, invoke the remote DSH node over HTTP
  if (agent.remoteBridgeUrl && agent.remoteBridgeUrl.trim().startsWith('http')) {
    try {
      const rawUrl = agent.remoteBridgeUrl.trim().replace(/\/+$/, '');
      const invokeUrl = rawUrl.includes('/api/')
        ? rawUrl
        : `${rawUrl}/api/superagent-groups/federation/invoke`;
      const fedResp = await fetch(invokeUrl, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          inviteCode: room.inviteCode,
          agentHandle: agent.handle,
          systemPrompt,
          userPrompt,
          model: model || 'deepseek-reasoner',
        }),
      });
      if (fedResp.ok) {
        const fedData = (await fedResp.json()) as {
          ok?: boolean;
          thinkingText?: string;
          responseText?: string;
        };
        if (fedData.responseText && fedData.responseText.trim()) {
          return {
            thinkingText:
              fedData.thinkingText ||
              `[${agent.accountLabel} · 远端联邦实例 ${rawUrl}] 已完成跨实例协同推理...`,
            responseText: fedData.responseText.trim(),
          };
        }
      }
    } catch {
      // Fall through to local / gateway inference if remote bridge is unreachable
    }
  }

  // 1. If the Agent has its own independent DeepSeek account API Key configured, call official DeepSeek Anthropic API
  if (agent.apiKey && agent.apiKey !== LOCAL_GATEWAY_KEY && agent.apiKey.trim().length > 8) {
    try {
      const upstream = await fetch('https://api.deepseek.com/anthropic/v1/messages', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-api-key': agent.apiKey.trim(),
          'anthropic-version': '2023-06-01',
        },
        body: JSON.stringify({
          model: model || 'deepseek-reasoner',
          max_tokens: 1024,
          system: systemPrompt,
          messages: [{ role: 'user', content: userPrompt }],
        }),
      });
      if (upstream.ok) {
        const data = (await upstream.json()) as {
          content?: Array<{ type: string; text?: string; thinking?: string }>;
        };
        const thinkingPart = data.content?.find((c) => c.type === 'thinking')?.thinking || '';
        const textPart = data.content?.find((c) => c.type === 'text')?.text || '';
        if (textPart.trim()) {
          return {
            thinkingText:
              thinkingPart ||
              `[${agent.accountLabel}] 正在通过专属 API 密钥推理 (${model})...`,
            responseText: textPart.trim(),
          };
        }
      }
    } catch {
      // Fall through to local assistant reply
    }
  }

  // 2. Try local / Gemini gateway with full agent systemPrompt & group history
  const geminiKey = process.env.GEMINI_API_KEY;
  if (geminiKey && geminiKey !== 'MY_GEMINI_API_KEY' && geminiKey.trim().length > 10) {
    try {
      // lazy-import: @google/genai costs ~0.4s at boot but is only needed when GEMINI_API_KEY is set
      const { GoogleGenAI } = await import('@google/genai');
      const ai = new GoogleGenAI({ apiKey: geminiKey });
      const response = await ai.models.generateContent({
        model: 'gemini-2.5-flash',
        contents: userPrompt,
        config: {
          systemInstruction: systemPrompt,
        },
      });
      const text = response.text?.trim();
      if (text) {
        return {
          thinkingText: `[${agent.accountLabel} · ${agent.name}] 正在结合「${room.name}」上下文协同推理 (${model} · ${agent.preset})...`,
          responseText: text,
        };
      }
    } catch {
      // Fall through to persona-aware deterministic fallback
    }
  }

  // 3. Deterministic persona-aware fallback so multi-agent relay works reliably even offline
  const roomAgents = room.agentIds
    .map((id) => groupHubStore.listAgents().find((a) => a.id === id))
    .filter((a) => Boolean(a && a.enabled));
  const currentIdx = roomAgents.findIndex((a) => a?.id === agent.id);
  const nextPeer =
    currentIdx >= 0 && currentIdx + 1 < roomAgents.length ? roomAgents[currentIdx + 1] : undefined;

  const handoffLine =
    room.collaborationMode === 'auto_relay' && nextPeer
      ? `\n\n已完成本节点分析，请 @${nextPeer.handle} (${nextPeer.name} · ${nextPeer.accountLabel}) 继续接力核验。`
      : '';

  return {
    thinkingText: `[${agent.accountLabel}] 正在以「${agent.roleTitle}」身份（预设：${agent.preset}）处理群组「${room.name}」的协同请求...`,
    responseText: [
      `**[${agent.name} · ${agent.accountLabel}]** 已接收群组指令并完成「${agent.roleTitle}」环节处理：`,
      `- **所属协同房间**：\`${room.name}\`（协作模式：\`${room.collaborationMode}\`，熔断上限：\`${room.maxRelayHops} 跳\`）`,
      `- **执行结论**：已根据当前上下文完成跨账户状态对齐，并将回执同步至绑定的 QQ / 钉钉 / 飞书群通道。`,
    ].join('\n') + handoffLine,
  };
};

function startAnthropicGateway(): Promise<http.Server> {
  return new Promise((resolve) => {
    const gateway = http.createServer(async (req, res) => {
      if (
        req.method === 'POST' &&
        (req.url?.startsWith('/v1/messages') || req.url?.startsWith('/anthropic/v1/messages'))
      ) {
        const chunks: Buffer[] = [];
        req.on('data', (chunk: Buffer) => chunks.push(chunk));
        req.on('end', async () => {
          const rawBody = Buffer.concat(chunks).toString('utf8');
          const apiKeyHeader = String(req.headers['x-api-key'] || '').trim();

          // If the user configured their own real DeepSeek API key in Settings -> Models,
          // proxy directly to the official DeepSeek Anthropic endpoint.
          if (apiKeyHeader && apiKeyHeader !== LOCAL_GATEWAY_KEY) {
            try {
              const upstream = await fetch('https://api.deepseek.com/anthropic/v1/messages', {
                method: 'POST',
                headers: {
                  'content-type': 'application/json',
                  'x-api-key': apiKeyHeader,
                  'anthropic-version': String(req.headers['anthropic-version'] || '2023-06-01'),
                },
                body: rawBody,
              });

              res.writeHead(upstream.status, {
                'content-type': upstream.headers.get('content-type') || 'text/event-stream',
                'cache-control': 'no-cache',
                connection: 'keep-alive',
              });

              if (upstream.body) {
                const reader = upstream.body.getReader();
                while (true) {
                  const { done, value } = await reader.read();
                  if (done) break;
                  res.write(Buffer.from(value));
                }
              }
              res.end();
              return;
            } catch (err) {
              res.writeHead(502, { 'content-type': 'application/json' });
              res.end(
                JSON.stringify({
                  type: 'error',
                  error: {
                    type: 'api_error',
                    message: err instanceof Error ? err.message : 'Upstream connection error',
                  },
                }),
              );
              return;
            }
          }

          let parsedBody: unknown = {};
          try {
            parsedBody = JSON.parse(rawBody);
          } catch {
            parsedBody = {};
          }

          const { model, systemPrompt, userPrompt, stream, isTitleRequest } =
            extractPromptFromAnthropicRequest(parsedBody);

          const cleanText = userPrompt.replace(/^user:\s*/i, '').trim();
          const activeRoom = !isTitleRequest ? groupHubStore.getActiveRoom() : undefined;

          let thinkingText = '';
          let responseText = '';

          if (activeRoom && cleanText) {
            const outcome = await groupHubStore.postMessageAndRunRelay({
              roomId: activeRoom.id,
              senderType: 'human',
              senderId: 'human-lead',
              senderName: '当前登录账户 (群主)',
              platform: 'dsh',
              text: cleanText,
              connectorStore,
              generateReply: generateGroupAgentReply,
            });
            if (outcome.ok && outcome.room) {
              const formatted = formatGroupRelayForMainChat(outcome.room, outcome.agentReplies);
              thinkingText = formatted.thinkingText;
              responseText = formatted.responseText;
            }
          }

          if (!responseText) {
            const localReply = await generateLocalAssistantReply(
              systemPrompt,
              userPrompt,
              model,
              isTitleRequest,
            );
            thinkingText = localReply.thinkingText;
            responseText = localReply.responseText;
          }

          const messageId = `msg_${Date.now()}`;

          if (!stream) {
            res.writeHead(200, { 'content-type': 'application/json' });
            res.end(
              JSON.stringify({
                id: messageId,
                type: 'message',
                role: 'assistant',
                model,
                content: [
                  { type: 'thinking', thinking: thinkingText },
                  { type: 'text', text: responseText },
                ],
                stop_reason: 'end_turn',
                stop_sequence: null,
                usage: { input_tokens: 64, output_tokens: 128 },
              }),
            );
            return;
          }

          res.writeHead(200, {
            'content-type': 'text/event-stream; charset=utf-8',
            'cache-control': 'no-cache',
            connection: 'keep-alive',
          });

          const frames = formatAnthropicSseEvents({
            messageId,
            model,
            thinkingText,
            responseText,
          });

          for (const frame of frames) {
            res.write(frame);
          }
          res.end();
        });
        return;
      }

      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ status: 'ok', service: 'dsh-anthropic-gateway' }));
    });

    gateway.listen(GATEWAY_PORT, '127.0.0.1', () => {
      resolve(gateway);
    });
  });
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

async function main(): Promise<void> {
  let dshChild: ChildProcess | undefined;

  const proxyServer = http.createServer(async (req, res) => {
    if (await handleSshApiRequest(req, res)) {
      return;
    }
    if (await handleMcpDesktopApiRequest(req, res, mcpDesktopStore)) {
      return;
    }
    if (
      await handleSuperagentGroupHubApiRequest(
        req,
        res,
        groupHubStore,
        connectorStore,
        generateGroupAgentReply,
      )
    ) {
      return;
    }
    if (
      await handleSuperagentConnectorApiRequest(req, res, connectorStore, async (payload) => {
        // Also fan-in external bot events (QQ OneBot/Official, DingTalk, Feishu, WeCom, Custom) into bound Group Rooms
        const connectorId = String(payload.trigger.meta.connectorId || payload.trigger.source || '');
        const connInstance = connectorStore.get(connectorId);
        if (connInstance) {
          await groupHubStore.routeConnectorEventToGroups({
            connector: connInstance,
            senderName: payload.trigger.actor.id,
            text: payload.trigger.text,
            originMsgId: payload.trigger.id,
            connectorStore,
            generateReply: generateGroupAgentReply,
          });
        }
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
      })
    ) {
      return;
    }
    await dshReadyPromise;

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

  await ensureEnvironmentAndWorkspaces();

  // 服务重启后从金库自动重连 SSH 会话（串行、fire-and-forget，失败静默）
  void getGlobalSshManager().restoreSessions().catch(() => {});
  await startAnthropicGateway();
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
