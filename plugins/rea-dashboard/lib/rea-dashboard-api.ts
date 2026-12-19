import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import type { ProfileMcpServerSpec } from '../../../src/utils/proxy-helpers.ts';

/**
 * Backend for the REA dashboard tab inside the 破甲控制台 page (dsh-purge-community
 * client). Serves read-only status, a cached `rea doctor`, and a one-shot
 * `rea analyze` launcher with persisted history. All REST, handled by the
 * harness proxy before it forwards anything to the dsh web server.
 *
 * Node-runtime selection and MCP env stay in server.ts (`buildLocalMcpServers`,
 * single source of truth shared with the boot-sync patch generator); this
 * module receives them via {@link ReaDashboardDeps}.
 */

export interface ReaDashboardDeps {
  getServers: () => Record<string, ProfileMcpServerSpec>;
  reaEntry: string;
  /** Regenerate cordis.patch.yml from the current mount selection (server.ts owns the constants). */
  writePatch: () => void | Promise<void>;
  /** Kill + respawn the dsh web subprocess (:3080) so the new MCP env takes effect. */
  restartWeb: () => Promise<void>;
  /** True while a dsh web restart triggered by a mount change is in flight. */
  isRestarting: () => boolean;
}

// ---------------------------------------------------------------------------
// history persistence
// ---------------------------------------------------------------------------

const HISTORY_DIR = path.join(os.homedir(), '.dsh', 'rea-dashboard');
const HISTORY_FILE = path.join(HISTORY_DIR, 'history.json');
const HISTORY_LIMIT = 30;

interface HistoryEntry {
  time: string;
  target: string;
  ok: boolean;
  durationMs?: number;
  procedureCount?: number;
  stringCount?: number;
  error?: string;
}

function readHistory(): HistoryEntry[] {
  try {
    const parsed = JSON.parse(fs.readFileSync(HISTORY_FILE, 'utf8')) as { entries?: HistoryEntry[] };
    return Array.isArray(parsed.entries) ? parsed.entries : [];
  } catch {
    return [];
  }
}

function appendHistory(entry: HistoryEntry): HistoryEntry[] {
  const entries = [entry, ...readHistory()].slice(0, HISTORY_LIMIT);
  try {
    fs.mkdirSync(HISTORY_DIR, { recursive: true });
    fs.writeFileSync(HISTORY_FILE, JSON.stringify({ entries }, null, 2), 'utf8');
  } catch {
    // best effort — the response still carries the fresh entry
  }
  return entries;
}

// ---------------------------------------------------------------------------
// rea CLI runner
// ---------------------------------------------------------------------------

interface RunResult {
  code: number | null;
  stdout: string;
  stderr: string;
  timedOut: boolean;
}

function runRea(
  deps: ReaDashboardDeps,
  args: string[],
  timeoutMs: number,
): Promise<RunResult> {
  return new Promise((resolve) => {
    const servers = deps.getServers();
    const node = servers.rea ? servers.rea.command : null;
    const env = servers.rea ? servers.rea.env : {};
    if (!node || !fs.existsSync(deps.reaEntry)) {
      resolve({ code: 1, stdout: '', stderr: 'rea-agents 未安装或没有满足版本要求的 Node 运行时', timedOut: false });
      return;
    }
    const child = spawn(node, [deps.reaEntry, ...args], {
      cwd: process.cwd(),
      env: { ...process.env, ...env },
      windowsHide: true,
    });
    let stdout = '';
    let stderr = '';
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      // Windows: kill the whole tree (Kuna may be a grandchild).
      if (process.platform === 'win32' && child.pid) {
        spawn('taskkill', ['/pid', String(child.pid), '/T', '/F'], { windowsHide: true });
      } else {
        child.kill('SIGKILL');
      }
    }, timeoutMs);
    child.stdout?.on('data', (d: Buffer) => {
      stdout += d.toString();
      if (stdout.length > 32 * 1024 * 1024) stdout = stdout.slice(-16 * 1024 * 1024);
    });
    child.stderr?.on('data', (d: Buffer) => {
      stderr += d.toString();
      if (stderr.length > 512 * 1024) stderr = stderr.slice(-256 * 1024);
    });
    child.on('close', (code) => {
      clearTimeout(timer);
      resolve({ code, stdout, stderr, timedOut });
    });
    child.on('error', (err) => {
      clearTimeout(timer);
      resolve({ code: 1, stdout, stderr: stderr + '\n' + err.message, timedOut });
    });
  });
}

function parseLeadingJson(text: string): Record<string, unknown> | null {
  try {
    return JSON.parse(text) as Record<string, unknown>;
  } catch {
    // fall through — CLI output may carry non-JSON preamble
  }
  const start = text.indexOf('{');
  if (start >= 0) {
    try {
      return JSON.parse(text.slice(start)) as Record<string, unknown>;
    } catch {
      return null;
    }
  }
  return null;
}

// ---------------------------------------------------------------------------
// caches (kuna version / doctor report)
// ---------------------------------------------------------------------------

let kunaCache: { at: number; version: string | null } | null = null;
let doctorCache: { at: number; payload: Record<string, unknown> } | null = null;
const KUNA_TTL_MS = 60_000;
const DOCTOR_TTL_MS = 300_000;

async function kunaVersion(exe: string): Promise<string | null> {
  if (kunaCache && Date.now() - kunaCache.at < KUNA_TTL_MS) {
    return kunaCache.version;
  }
  let version: string | null = null;
  try {
    const result = await new Promise<RunResult>((resolve) => {
      const child = spawn(exe, ['--version'], { windowsHide: true });
      let out = '';
      let err = '';
      const timer = setTimeout(() => child.kill('SIGKILL'), 15000);
      child.stdout?.on('data', (d: Buffer) => {
        out += d.toString();
      });
      child.stderr?.on('data', (d: Buffer) => {
        err += d.toString();
      });
      child.on('close', (code) => {
        clearTimeout(timer);
        resolve({ code, stdout: out, stderr: err, timedOut: false });
      });
      child.on('error', (e) => {
        clearTimeout(timer);
        resolve({ code: 1, stdout: out, stderr: e.message, timedOut: false });
      });
    });
    if (result.code === 0 && result.stdout.trim()) {
      version = result.stdout.trim().split(/\r?\n/)[0];
    }
  } catch {
    version = null;
  }
  kunaCache = { at: Date.now(), version };
  return version;
}

async function runDoctor(
  deps: ReaDashboardDeps,
  force: boolean,
): Promise<Record<string, unknown>> {
  if (!force && doctorCache && Date.now() - doctorCache.at < DOCTOR_TTL_MS) {
    return { ...doctorCache.payload, cached: true };
  }
  const result = await runRea(deps, ['doctor', '--json'], 120_000);
  const data = parseLeadingJson(result.stdout);
  const payload: Record<string, unknown> = data
    ? { ok: true, data, cachedAt: new Date().toISOString() }
    : {
        ok: false,
        error: result.timedOut
          ? 'doctor 超时（120s）'
          : (result.stderr || result.stdout || 'doctor 无输出').slice(-400),
      };
  if (payload.ok) {
    doctorCache = { at: Date.now(), payload };
    // let listEngines re-derive ghidra/ida/jadx from the fresh doctor payload
    enginesCache = null;
  }
  return payload;
}

// ---------------------------------------------------------------------------
// engine inventory (external reverse-engineering engines REA can drive)
// ---------------------------------------------------------------------------

interface EngineStatus {
  id: string;
  installed: boolean;
  version?: string;
  /** Path for found binaries, or an explanatory note (未体检 / 仅 Linux 可用). */
  detail?: string;
}

/** Providers inspected by `rea doctor` itself (versioned, registration-aware). */
const DOCTOR_ENGINES = ['ghidra', 'ida', 'jadx'];
/** Plain external binaries the adb/frida/apktool families shell out to; probe PATH.
 *  (jeb 裁掉了：商业授权未购入，面板不再列出。) */
const PATH_ENGINES = ['frida', 'adb', 'apktool'];

let enginesCache: { at: number; engines: EngineStatus[] } | null = null;
const ENGINES_TTL_MS = 60_000;

/** First hit of `where.exe <name>`, or null. Exits non-zero when not found. */
function whichBin(name: string): Promise<string | null> {
  return new Promise((resolve) => {
    const child = spawn('where.exe', [name], { windowsHide: true });
    let out = '';
    const timer = setTimeout(() => {
      try { child.kill(); } catch {}
      resolve(null);
    }, 5000);
    child.stdout?.on('data', (d: Buffer) => {
      out += d.toString();
    });
    child.on('close', (code) => {
      clearTimeout(timer);
      const first = out.trim().split(/\r?\n/)[0];
      resolve(code === 0 && out.trim() ? first : null);
    });
    child.on('error', () => {
      clearTimeout(timer);
      resolve(null);
    });
  });
}

/**
 * Full engine inventory. kuna from its install dir, ghidra/ida/jadx from the
 * cached doctor payload (warn 「未体检」 until a doctor run happened), and the
 * shell-out binaries from PATH. hopper（仅 Linux）与 jeb（商业授权）已裁掉，
 * 不再进入面板清单。
 */
async function listEngines(deps: ReaDashboardDeps): Promise<EngineStatus[]> {
  if (enginesCache && Date.now() - enginesCache.at < ENGINES_TTL_MS) {
    return enginesCache.engines;
  }
  const engines: EngineStatus[] = [];
  const kunaExe = path.join(os.homedir(), '.dsh', 'tools', 'kuna', 'kuna.exe');
  const kunaInstalled = fs.existsSync(kunaExe);
  engines.push({
    id: 'kuna',
    installed: kunaInstalled,
    version: kunaInstalled ? ((await kunaVersion(kunaExe)) || undefined) : undefined,
    detail: kunaInstalled ? kunaExe : undefined,
  });
  const data = doctorCache && doctorCache.payload.ok
    ? ((doctorCache.payload.data || {}) as { providerInspections?: Array<{ id: string; available: boolean; version?: string }> })
    : {};
  const inspections = Array.isArray(data.providerInspections) ? data.providerInspections : [];
  for (const id of DOCTOR_ENGINES) {
    const ins = inspections.find((p) => p.id === id);
    engines.push({
      id,
      installed: Boolean(ins && ins.available),
      version: ins && ins.version ? ins.version : undefined,
      detail: ins ? undefined : '未体检 —— 运行「运行体检」或「重建目录」获取实测结果',
    });
  }
  for (const id of PATH_ENGINES) {
    const found = await whichBin(id);
    engines.push({ id, installed: Boolean(found), detail: found || undefined });
  }
  enginesCache = { at: Date.now(), engines };
  return engines;
}

// ---------------------------------------------------------------------------
// summary
// ---------------------------------------------------------------------------

async function buildSummary(deps: ReaDashboardDeps): Promise<Record<string, unknown>> {
  const servers = deps.getServers();
  const rea = servers.rea || null;
  const kunaExe = path.join(os.homedir(), '.dsh', 'tools', 'kuna', 'kuna.exe');
  const specsDir = path.join(os.homedir(), '.dsh', 'tools', 'kuna', 'specs');
  const kunaExists = fs.existsSync(kunaExe);
  return {
    registered: Boolean(rea),
    command: rea ? rea.command : null,
    args: rea ? rea.args : null,
    cwd: rea ? rea.cwd : null,
    env: rea ? rea.env : {},
    nodeRuntime: { current: process.versions.node },
    mounted: readMountedFamilies(),
    restarting: deps.isRestarting(),
    engines: await listEngines(deps),
    kuna: {
      exe: kunaExe,
      exists: kunaExists,
      version: kunaExists ? await kunaVersion(kunaExe) : null,
      specsDir,
      specsOk: fs.existsSync(specsDir),
    },
  };
}

// ---------------------------------------------------------------------------
// HTTP plumbing (mirrors mcp-desktop-store.ts conventions)
// ---------------------------------------------------------------------------

function sendJson(res: http.ServerResponse, status: number, data: unknown): void {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'content-length': Buffer.byteLength(body),
  });
  res.end(body);
}

async function readJsonBody(req: http.IncomingMessage): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(chunk as Buffer);
  }
  const raw = Buffer.concat(chunks).toString('utf8');
  try {
    return raw ? (JSON.parse(raw) as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

// ---------------------------------------------------------------------------
// tool families / mount persistence / catalog
// ---------------------------------------------------------------------------

/** REA's published tool-family contract (node_modules/rea-agents/dist/contracts/toolFamilyIds.js),
 *  minus `jeb` —— 该族 4 个工具全部依赖商业引擎 JEB，本机不购入，直接裁掉。 */
const REA_FAMILIES = [
  'direct', 'enhanced', 'native', 'artifact', 'managed', 'firmware', 'uefi',
  'android', 'pcap', 'flutter', 'frida', 'apktool', 'adb', 'browser',
  'electron', 'javascript-runtime', 'application', 'session',
];

/**
 * Families mounted when no explicit selection exists (mount.json absent).
 * REA advertises 285 tools (~860 KB of schema) with no scope, so keep a
 * curated ~48-tool default on this machine.
 */
export const REA_DEFAULT_FAMILIES = ['session', 'enhanced', 'electron', 'javascript-runtime'];

/**
 * Families whose tools are executed by external engines; every other family
 * runs inside REA itself. Used to render "tool location" in the dashboard.
 */
const FAMILY_EXTERNAL_PROVIDERS: Record<string, string[]> = {
  native: ['kuna', 'ghidra', 'ida'],
  enhanced: ['kuna', 'ghidra', 'ida'],
  android: ['jadx'],
  frida: ['frida'],
  apktool: ['apktool'],
  adb: ['adb'],
};

const MOUNT_FILE = path.join(HISTORY_DIR, 'mount.json');
const CATALOG_FILE = path.join(HISTORY_DIR, 'catalog.json');

/** Persisted dashboard mount selection; null falls back to {@link REA_DEFAULT_FAMILIES}. */
export function readMountedFamilies(): string[] | null {
  try {
    const parsed = JSON.parse(fs.readFileSync(MOUNT_FILE, 'utf8')) as { families?: unknown };
    const families = Array.isArray(parsed.families)
      ? parsed.families.filter((f): f is string => typeof f === 'string' && REA_FAMILIES.includes(f))
      : [];
    return families.length ? families : null;
  } catch {
    return null;
  }
}

interface CatalogTool {
  name: string;
  description: string;
}

interface CatalogFamily {
  id: string;
  builtin: boolean;
  external: string[];
  toolCount: number;
  tools: CatalogTool[];
}

interface CatalogPayload {
  builtAt: string;
  families: CatalogFamily[];
  providers: Array<{ id: string; available: boolean; version?: string }>;
}

function readCatalog(): CatalogPayload | null {
  try {
    const parsed = JSON.parse(fs.readFileSync(CATALOG_FILE, 'utf8')) as CatalogPayload;
    return Array.isArray(parsed.families) ? parsed : null;
  } catch {
    return null;
  }
}

/**
 * Spawn one throwaway REA MCP stdio process scoped to a single family and
 * collect its tools/list result (name + description). ~2s per family.
 */
function probeFamilyTools(deps: ReaDashboardDeps, family: string): Promise<CatalogTool[]> {
  return new Promise((resolve) => {
    const servers = deps.getServers();
    const rea = servers.rea;
    if (!rea || !fs.existsSync(deps.reaEntry)) {
      resolve([]);
      return;
    }
    const tools: CatalogTool[] = [];
    let settled = false;
    const child = spawn(rea.command, [deps.reaEntry, 'mcp'], {
      cwd: rea.cwd || process.cwd(),
      env: { ...process.env, ...rea.env, REA_MCP_TOOL_FAMILIES: family },
      windowsHide: true,
      stdio: ['pipe', 'pipe', 'pipe'],
    });
    const finish = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (process.platform === 'win32' && child.pid) {
        spawn('taskkill', ['/pid', String(child.pid), '/T', '/F'], { windowsHide: true });
      } else {
        try { child.kill('SIGKILL'); } catch {}
      }
      resolve(tools);
    };
    const timer = setTimeout(finish, 45_000);
    let buf = '';
    child.stdout?.on('data', (d: Buffer) => {
      buf += d.toString();
      let idx: number;
      while ((idx = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, idx).trim();
        buf = buf.slice(idx + 1);
        if (!line) continue;
        try {
          const msg = JSON.parse(line) as { id?: number; result?: { tools?: Array<{ name?: string; description?: string }> } };
          if (msg.id === 2 && msg.result && Array.isArray(msg.result.tools)) {
            for (const t of msg.result.tools) {
              tools.push({ name: String(t.name || ''), description: String(t.description || '') });
            }
            finish();
          }
        } catch {
          // non-JSON banner line — ignore
        }
      }
    });
    child.on('error', finish);
    child.on('close', finish);
    child.stdin?.write(
      JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2024-11-05', capabilities: {}, clientInfo: { name: 'rea-dashboard', version: '1.0.0' } } }) + '\n',
    );
    child.stdin?.write(JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }) + '\n');
    child.stdin?.write(JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'tools/list' }) + '\n');
  });
}

let catalogBusy = false;

async function buildCatalog(deps: ReaDashboardDeps, force: boolean): Promise<CatalogPayload> {
  const existing = force ? null : readCatalog();
  if (existing) return existing;
  if (catalogBusy) {
    throw Object.assign(new Error('目录构建已在进行中'), { busy: true });
  }
  catalogBusy = true;
  try {
    // Warm the doctor cache so listEngines can report ghidra/ida/jadx with
    // real inspection results instead of the 「未体检」 placeholder.
    await runDoctor(deps, false);
    const families: CatalogFamily[] = [];
    for (const id of REA_FAMILIES) {
      const tools = await probeFamilyTools(deps, id);
      families.push({
        id,
        builtin: !FAMILY_EXTERNAL_PROVIDERS[id],
        external: FAMILY_EXTERNAL_PROVIDERS[id] || [],
        toolCount: tools.length,
        tools,
      });
    }
    const payload: CatalogPayload = {
      builtAt: new Date().toISOString(),
      families,
      providers: (await listEngines(deps)).map((e) => ({ id: e.id, available: e.installed, version: e.version })),
    };
    fs.mkdirSync(HISTORY_DIR, { recursive: true });
    fs.writeFileSync(CATALOG_FILE, JSON.stringify(payload, null, 2), 'utf8');
    return payload;
  } finally {
    catalogBusy = false;
  }
}

let analyzeBusy = false;

export async function handleReaDashboardApiRequest(
  req: http.IncomingMessage,
  res: http.ServerResponse,
  deps: ReaDashboardDeps,
): Promise<boolean> {
  const pathname = new URL(req.url || '/', 'http://localhost').pathname;
  if (!pathname.startsWith('/api/rea-dashboard')) {
    return false;
  }

  try {
    if (req.method === 'GET' && pathname === '/api/rea-dashboard/summary') {
      sendJson(res, 200, await buildSummary(deps));
      return true;
    }

    if (req.method === 'GET' && pathname === '/api/rea-dashboard/history') {
      sendJson(res, 200, { entries: readHistory() });
      return true;
    }

    // Cached tool catalog (family → tools + location). POST rebuilds it.
    if (req.method === 'GET' && pathname === '/api/rea-dashboard/catalog') {
      const cached = readCatalog();
      if (cached) {
        sendJson(res, 200, cached);
      } else if (catalogBusy) {
        sendJson(res, 202, { building: true });
      } else {
        sendJson(res, 200, { builtAt: null, families: [], providers: [] });
      }
      return true;
    }

    if (req.method === 'POST' && pathname === '/api/rea-dashboard/catalog') {
      try {
        const body = await readJsonBody(req);
        sendJson(res, 200, await buildCatalog(deps, body.force === true));
      } catch (err) {
        if (err && (err as { busy?: boolean }).busy) {
          sendJson(res, 409, { building: true, error: (err as Error).message });
        } else {
          sendJson(res, 500, { error: err instanceof Error ? err.message : String(err) });
        }
      }
      return true;
    }

    if (req.method === 'GET' && pathname === '/api/rea-dashboard/mount') {
      sendJson(res, 200, {
        families: readMountedFamilies() || REA_DEFAULT_FAMILIES,
        default: REA_DEFAULT_FAMILIES,
        all: REA_FAMILIES,
        restarting: deps.isRestarting(),
      });
      return true;
    }

    // Persist a mount selection, regenerate cordis.patch.yml, then restart the
    // dsh web subprocess in the background so the new MCP env takes effect.
    if (req.method === 'POST' && pathname === '/api/rea-dashboard/mount') {
      const body = await readJsonBody(req);
      const raw = Array.isArray(body.families) ? body.families.map(String) : [];
      const families = [...new Set(raw)];
      const invalid = families.filter((f) => !REA_FAMILIES.includes(f));
      if (invalid.length) {
        sendJson(res, 400, { error: '未知工具族: ' + invalid.join(', ') });
        return true;
      }
      if (!families.length) {
        sendJson(res, 400, { error: '至少选择一个工具族' });
        return true;
      }
      fs.mkdirSync(HISTORY_DIR, { recursive: true });
      fs.writeFileSync(
        MOUNT_FILE,
        JSON.stringify({ families, updatedAt: new Date().toISOString() }, null, 2),
        'utf8',
      );
      try {
        await deps.writePatch();
      } catch (err) {
        sendJson(res, 500, { error: '写入 cordis.patch.yml 失败: ' + (err instanceof Error ? err.message : String(err)) });
        return true;
      }
      sendJson(res, 200, { ok: true, families, restarting: true });
      Promise.resolve()
        .then(() => deps.restartWeb())
        .catch((err) => console.error('[rea-dashboard] dsh web restart failed:', err));
      return true;
    }

    if (req.method === 'POST' && pathname === '/api/rea-dashboard/doctor') {
      const body = await readJsonBody(req);
      sendJson(res, 200, await runDoctor(deps, body.force === true));
      return true;
    }

    if (req.method === 'POST' && pathname === '/api/rea-dashboard/analyze') {
      if (analyzeBusy) {
        sendJson(res, 409, { error: '已有分析在运行，请等待完成' });
        return true;
      }
      const body = await readJsonBody(req);
      const target = String(body.path || '').trim();
      if (!target || !path.isAbsolute(target)) {
        sendJson(res, 400, { error: '需要目标文件的绝对路径' });
        return true;
      }
      let stat: fs.Stats;
      try {
        stat = fs.statSync(target);
      } catch {
        sendJson(res, 400, { error: '目标不存在: ' + target });
        return true;
      }
      if (!stat.isFile()) {
        sendJson(res, 400, { error: '目标不是文件: ' + target });
        return true;
      }

      analyzeBusy = true;
      const t0 = Date.now();
      try {
        const result = await runRea(deps, ['analyze', target, '--json'], 600_000);
        const durationMs = Date.now() - t0;
        const data = parseLeadingJson(result.stdout);
        let entry: HistoryEntry;
        if (data && result.code === 0) {
          // REA emits an evidence report; the numeric inventory lives under
          // normalized_result (with a flat fallback for older shapes).
          const norm = (data.normalized_result || {}) as Record<string, unknown>;
          const pick = (key: string): number | undefined =>
            typeof norm[key] === 'number'
              ? (norm[key] as number)
              : typeof data[key] === 'number'
                ? (data[key] as number)
                : undefined;
          entry = {
            time: new Date().toISOString(),
            target,
            ok: true,
            durationMs,
            procedureCount: pick('procedure_count'),
            stringCount: pick('string_count'),
          };
        } else {
          entry = {
            time: new Date().toISOString(),
            target,
            ok: false,
            durationMs,
            error: result.timedOut
              ? '分析超时（600s）'
              : (result.stderr || result.stdout || 'analyze 无输出（exit ' + result.code + '）').slice(-400),
          };
        }
        const entries = appendHistory(entry);
        sendJson(res, 200, { ...entry, entries });
      } catch (err) {
        const entry: HistoryEntry = {
          time: new Date().toISOString(),
          target,
          ok: false,
          durationMs: Date.now() - t0,
          error: err instanceof Error ? err.message : String(err),
        };
        const entries = appendHistory(entry);
        sendJson(res, 200, { ...entry, entries });
      } finally {
        analyzeBusy = false;
      }
      return true;
    }

    sendJson(res, 404, { error: 'unknown rea-dashboard endpoint' });
    return true;
  } catch (err) {
    sendJson(res, 500, { error: err instanceof Error ? err.message : String(err) });
    return true;
  }
}
