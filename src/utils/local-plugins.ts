// 本地插件内核：把项目自身功能做成可插拔的「插件文件夹」。
//
// 每个插件占 plugins/<id>/ 一个目录，自带 plugin.json 清单：
//   - client.js  浏览器端片段（由 buildHarnessClientPlugin 按启用状态拼进
//                dsh-harness-community 的 client.js，调用 registerHarnessFeature 注册功能）
//   - server.ts  服务端插件（默认导出工厂函数，返回 handler / services / hooks）
// 删除整个插件目录（或把 enabled 设为 false）即可在下次 boot sync / 重启后
// 彻底摘除该功能，无需改动内核文件。
import fs from 'node:fs';
import path from 'node:path';
import type http from 'node:http';
import { pathToFileURL } from 'node:url';
import type { ProfileMcpServerSpec } from './proxy-helpers.ts';

export interface LocalPluginManifest {
  id: string;
  name: string;
  description?: string;
  /** 设为 false 可停用插件而不删除目录；缺省为启用。 */
  enabled?: boolean;
  /** 加载与挂载顺序（升序）；缺省 100。 */
  order?: number;
  /** 服务端入口（相对插件目录），缺省探测 server.ts；显式空串表示无服务端入口。 */
  server?: string;
  /** 客户端片段（相对插件目录），缺省探测 client.js；显式空串表示无客户端片段。 */
  client?: string;
}

export interface LocalPluginRecord {
  id: string;
  dir: string;
  manifest: LocalPluginManifest;
  enabled: boolean;
  order: number;
  serverEntry: string | null;
  clientEntry: string | null;
}

function resolveEntry(dir: string, configured: string | undefined, fallback: string): string | null {
  if (configured === '') return null;
  const candidate = path.join(dir, configured || fallback);
  return fs.existsSync(candidate) ? candidate : null;
}

/** 扫描 plugins/<id>/plugin.json，返回全部插件（含已停用），按 order 升序。 */
export function discoverLocalPlugins(rootDir = process.cwd()): LocalPluginRecord[] {
  const pluginsDir = path.join(rootDir, 'plugins');
  if (!fs.existsSync(pluginsDir)) return [];
  const records: LocalPluginRecord[] = [];
  for (const ent of fs.readdirSync(pluginsDir, { withFileTypes: true })) {
    if (!ent.isDirectory()) continue;
    const dir = path.join(pluginsDir, ent.name);
    const manifestPath = path.join(dir, 'plugin.json');
    if (!fs.existsSync(manifestPath)) continue;
    let manifest: LocalPluginManifest;
    try {
      manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8')) as LocalPluginManifest;
    } catch (err) {
      console.warn(`[local-plugins] 跳过 ${ent.name}：plugin.json 解析失败: ${String(err)}`);
      continue;
    }
    if (!manifest || typeof manifest.id !== 'string' || !manifest.id) {
      console.warn(`[local-plugins] 跳过 ${ent.name}：plugin.json 缺少 id`);
      continue;
    }
    if (manifest.id !== ent.name) {
      console.warn(`[local-plugins] ${ent.name}：plugin.json 的 id（${manifest.id}）与目录名不一致`);
    }
    records.push({
      id: manifest.id,
      dir,
      manifest,
      enabled: manifest.enabled !== false,
      order: typeof manifest.order === 'number' ? manifest.order : 100,
      serverEntry: resolveEntry(dir, manifest.server, 'server.ts'),
      clientEntry: resolveEntry(dir, manifest.client, 'client.js'),
    });
  }
  return records.sort((a, b) => a.order - b.order || a.id.localeCompare(b.id));
}

export function getEnabledLocalPlugins(rootDir = process.cwd()): LocalPluginRecord[] {
  return discoverLocalPlugins(rootDir).filter((p) => p.enabled);
}

export function getLocalPlugin(rootDir: string, id: string): LocalPluginRecord | undefined {
  return discoverLocalPlugins(rootDir).find((p) => p.id === id);
}

/** 启用 / 停用插件（改写 plugin.json 的 enabled 字段）。 */
export function setPluginEnabled(rootDir: string, id: string, enabled: boolean): boolean {
  const rec = getLocalPlugin(rootDir, id);
  if (!rec) return false;
  rec.manifest.enabled = enabled;
  fs.writeFileSync(path.join(rec.dir, 'plugin.json'), `${JSON.stringify(rec.manifest, null, 2)}\n`, 'utf8');
  return true;
}

/** 已启用插件的客户端片段源码（预留给构建产物内联；当前由 buildHarnessClientPlugin 使用）。 */
export function getEnabledClientFragments(rootDir = process.cwd()): Array<{ id: string; source: string }> {
  const out: Array<{ id: string; source: string }> = [];
  for (const plugin of getEnabledLocalPlugins(rootDir)) {
    if (!plugin.clientEntry) continue;
    try {
      out.push({ id: plugin.id, source: fs.readFileSync(plugin.clientEntry, 'utf8') });
    } catch (err) {
      console.warn(`[local-plugins] 读取客户端片段失败 ${plugin.id}: ${String(err)}`);
    }
  }
  return out;
}

export interface LocalIngestForwardResult {
  ok: boolean;
  outcome?: string;
  error?: string;
}

/** 服务端插件工厂拿到的宿主上下文（内核提供的基础能力 + 插件间服务查找）。 */
export interface LocalServerPluginContext {
  rootDir: string;
  workspaceRoot: string;
  defaultWorkspaceDir: string;
  profileDir: string;
  services: Record<string, unknown>;
  getService<T = unknown>(name: string): T | undefined;
  /** 重新生成 ~/.dsh/profiles/web/cordis.patch.yml（含各插件贡献的 MCP 服务）。 */
  rewriteProfilePatch(): void;
  /** 重启 dsh web 子进程（:3080），用于挂载配置生效。 */
  restartDshWeb(): Promise<void>;
  isRestarting(): boolean;
  /** 把外部机器人事件转发给 dsh web 的 /orchestrator/api/connectors/ingest。 */
  forwardConnectorIngest(payload: unknown): Promise<LocalIngestForwardResult>;
  log(...args: unknown[]): void;
}

export interface LocalServerPluginInstance {
  /** 本插件对外提供的服务，注册进共享 services（键名约定见各插件）。 */
  services?: Record<string, unknown>;
  /** 在代理转发到 dsh web 之前拦截并处理 HTTP 请求；返回 true 表示已响应。 */
  handleRequest?: (req: http.IncomingMessage, res: http.ServerResponse) => Promise<boolean> | boolean;
  /** boot sync 阶段执行的补丁钩子（仅在真正执行 boot sync 时调用）。 */
  onBootSync?: () => void;
  /** 全部插件加载完毕、dsh web 启动前调用（例如启动本地网关门服务）。 */
  start?: () => Promise<void> | void;
  /** 贡献给 cordis.patch.yml 的本地 stdio MCP 服务定义。 */
  mcpServers?: () => Record<string, ProfileMcpServerSpec>;
}

export interface LocalServerPluginModule {
  default?: (ctx: LocalServerPluginContext) => LocalServerPluginInstance | Promise<LocalServerPluginInstance>;
  createServerPlugin?: (ctx: LocalServerPluginContext) => LocalServerPluginInstance | Promise<LocalServerPluginInstance>;
}

export interface LoadedLocalServerPlugin {
  id: string;
  record: LocalPluginRecord;
  instance: LocalServerPluginInstance;
}

/** 按启用顺序动态加载服务端插件；单个插件加载失败只告警，不影响宿主启动。 */
export async function loadEnabledServerPlugins(
  rootDir: string,
  makeContext: (record: LocalPluginRecord) => LocalServerPluginContext,
): Promise<LoadedLocalServerPlugin[]> {
  const loaded: LoadedLocalServerPlugin[] = [];
  const sharedServices: Record<string, unknown> = {};
  for (const record of getEnabledLocalPlugins(rootDir)) {
    if (!record.serverEntry) continue;
    try {
      const mod = (await import(pathToFileURL(record.serverEntry).href)) as LocalServerPluginModule;
      const factory = typeof mod.default === 'function' ? mod.default : mod.createServerPlugin;
      if (typeof factory !== 'function') {
        console.warn(`[local-plugins] ${record.id}：服务端入口没有导出工厂函数，已跳过`);
        continue;
      }
      const ctx = makeContext(record);
      ctx.services = sharedServices;
      ctx.getService = <T = unknown>(name: string): T | undefined => sharedServices[name] as T | undefined;
      const instance = (await factory(ctx)) || {};
      if (instance.services) Object.assign(sharedServices, instance.services);
      loaded.push({ id: record.id, record, instance });
      console.log(`[local-plugins] 已加载服务端插件：${record.id}`);
    } catch (err) {
      console.error(`[local-plugins] 加载服务端插件失败 ${record.id}:`, err);
    }
  }
  return loaded;
}
