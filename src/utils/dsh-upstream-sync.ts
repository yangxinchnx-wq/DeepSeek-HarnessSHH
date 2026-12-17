import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { buildLuminexCanvasRuntimeCode, buildLuminexPresetCss } from './luminex-theme.ts';

// --- no-op write guard -------------------------------------------------------
// Boot sync rewrites a lot of files under node_modules. Writing byte-identical
// content still bumps mtime, and the running dsh web watches those files
// (dsh-hmr), so a re-run — `npm test`, a regen script, a second boot — hot
// reloads plugins mid-session and drops Cordis services. The composer bar then
// dies with "ui-conversation: conversation service unavailable" and stays dead
// until the page is reloaded. Skipping writes whose content is already
// identical keeps re-runs side-effect free.
{
  const fsAny = fs as unknown as {
    writeFileSync: (...args: unknown[]) => void;
    copyFileSync: (...args: unknown[]) => void;
    cpSync: (...args: unknown[]) => void;
  };
  const origWrite = fsAny.writeFileSync;
  const origCopy = fsAny.copyFileSync;
  const origCp = fsAny.cpSync;
  const sameContent = (dest: string, next: Buffer): boolean => {
    try {
      return fs.readFileSync(dest).equals(next);
    } catch {
      return false;
    }
  };
  const treeIdentical = (src: string, dest: string): boolean => {
    try {
      const st = fs.statSync(src);
      const dt = fs.statSync(dest);
      if (st.isDirectory() !== dt.isDirectory()) return false;
      if (!st.isDirectory()) return sameContent(dest, fs.readFileSync(src));
      const a = fs.readdirSync(src).sort();
      const b = fs.readdirSync(dest).sort();
      if (a.length !== b.length || a.some((n, i) => n !== b[i])) return false;
      return a.every((n) => treeIdentical(path.join(src, n), path.join(dest, n)));
    } catch {
      return false;
    }
  };
  fsAny.writeFileSync = (p: unknown, data: unknown, opts?: unknown) => {
    try {
      const flag =
        typeof opts === 'object' && opts !== null ? (opts as { flag?: string }).flag : undefined;
      if (typeof p === 'string' && !flag && fs.existsSync(p)) {
        const next =
          typeof data === 'string'
            ? Buffer.from(data, 'utf8')
            : Buffer.isBuffer(data)
              ? data
              : null;
        if (next && sameContent(p, next)) return;
      }
    } catch {
      /* fall through to the real write */
    }
    return origWrite(p, data, opts);
  };
  fsAny.copyFileSync = (src: unknown, dest: unknown, ...rest: unknown[]) => {
    try {
      if (typeof src === 'string' && typeof dest === 'string' && fs.existsSync(dest)) {
        if (sameContent(dest, fs.readFileSync(src))) return;
      }
    } catch {
      /* fall through to the real copy */
    }
    return origCopy(src, dest, ...rest);
  };
  fsAny.cpSync = (src: unknown, dest: unknown, ...rest: unknown[]) => {
    try {
      if (typeof src === 'string' && typeof dest === 'string' && fs.existsSync(dest)) {
        if (treeIdentical(src, dest)) return;
      }
    } catch {
      /* fall through to the real copy */
    }
    // Windows: the dev server / antivirus may hold a transient lock on plugin
    // dirs mid-copy (EPIPE/EPERM errno 32). Retry a few times before giving up.
    let lastErr: unknown;
    for (let attempt = 0; attempt < 4; attempt++) {
      try {
        return origCp(src, dest, ...rest);
      } catch (err) {
        lastErr = err;
        const code = (err as NodeJS.ErrnoException)?.code;
        if (code !== 'EPIPE' && code !== 'EPERM' && code !== 'EACCES') throw err;
        // synchronous sleep (no timer handles in this build-time path)
        Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 250 * (attempt + 1));
      }
    }
    throw lastErr;
  };
}

const WEB_SEARCH_LOCALES: Record<string, { meta: { title: string; description?: string } }> = {
  'de.json': {
    meta: {
      title: 'Einstellungen für Websuche und Webabruf',
      description:
        'Wählen Sie die Anbieter für Websuche und Webabruf und konfigurieren Sie Schlüssel, Dienstadresse und Limits der DeepSeek-Anbieter.',
    },
  },
  'en.json': {
    meta: {
      title: 'ui-settings-web-search',
    },
  },
  'es.json': {
    meta: {
      title: 'Configuración de búsqueda y obtención web',
      description:
        'Elija los proveedores de búsqueda y obtención web y configure la clave, la dirección del servicio y los límites de los proveedores DeepSeek.',
    },
  },
  'fr.json': {
    meta: {
      title: 'Paramètres de recherche et de récupération web',
      description:
        "Choisissez les fournisseurs de recherche et de récupération web, et configurez la clé, l'adresse du service et les limites des fournisseurs DeepSeek.",
    },
  },
  'ja.json': {
    meta: {
      title: 'Web 検索と取得の設定',
      description:
        'Web 検索と Web 取得のプロバイダーを選択し、DeepSeek プロバイダーのキー、サービスアドレス、上限を設定します。',
    },
  },
  'pt.json': {
    meta: {
      title: 'Configurações de pesquisa e obtenção na web',
      description:
        'Escolha os provedores de pesquisa e obtenção na web e configure a chave, o endereço do serviço e os limites dos provedores DeepSeek.',
    },
  },
  'ru.json': {
    meta: {
      title: 'Настройки веб-поиска и загрузки',
      description:
        'Выберите поставщиков веб-поиска и загрузки и настройте ключ, адрес службы и ограничения поставщиков DeepSeek.',
    },
  },
  'zh.json': {
    meta: {
      title: '网页搜索与获取设置',
      description: '选择网页搜索与网页获取的提供方，并配置 DeepSeek 提供方的密钥、服务地址和上限。',
    },
  },
};

const MCP_MANAGER_LOCALES: Record<string, { meta: { title: string; description: string } }> = {
  'de.json': {
    meta: {
      title: 'MCP-Serververwaltung',
      description:
        'Verwaltet die MCP-Server, die in den Einstellungen konfiguriert oder von Plugins registriert wurden, und meldet ihren Verbindungsstatus.',
    },
  },
  'en.json': {
    meta: {
      title: 'MCP server manager',
      description:
        'Manage the MCP servers configured in Settings or registered by plugins, and report their connection status.',
    },
  },
  'es.json': {
    meta: {
      title: 'Administrador de servidores MCP',
      description:
        'Administra los servidores MCP configurados en Configuración o registrados por complementos e informa su estado de conexión.',
    },
  },
  'fr.json': {
    meta: {
      title: 'Gestionnaire de serveurs MCP',
      description:
        'Gère les serveurs MCP configurés dans les Paramètres ou enregistrés par des plugins, et indique leur état de connexion.',
    },
  },
  'ja.json': {
    meta: {
      title: 'MCP サーバー管理',
      description:
        '設定で構成した MCP サーバーとプラグインが登録した MCP サーバーを管理し、その接続状態を報告します。',
    },
  },
  'pt.json': {
    meta: {
      title: 'Gerenciador de servidores MCP',
      description:
        'Gerencia os servidores MCP configurados em Configurações ou registrados por plugins e informa o status da conexão deles.',
    },
  },
  'ru.json': {
    meta: {
      title: 'Управление MCP-серверами',
      description:
        'Управляет MCP-серверами, настроенными в «Настройках» или зарегистрированными плагинами, и сообщает их состояние подключения.',
    },
  },
  'zh.json': {
    meta: {
      title: 'MCP 服务器管理',
      description: '管理在设置中配置或由插件注册的 MCP 服务器，并报告它们的连接状态。',
    },
  },
};

const WEB_REMOTE_SPEC_CODE = `{
\tpackage: "@deepseek-ai/dsh-web",
\tmethods: {
\t\t"web/listProviders": {
\t\t\tservice: "web",
\t\t\tdescription: "List every registered search and fetch provider with its localized description.",
\t\t\tinvocation: { kind: "direct" },
\t\t\tparameters: [],
\t\t\tresult: {
\t\t\t\tmode: "strict",
\t\t\t\ttypeSymbol: "@deepseek-ai/dsh-web/types#WebProviderCatalog",
\t\t\t\tcreate: () => z.object({
\t\t\t\t\tsearch: z.array(z.object({ id: z.string(), description: z.record(z.string(), z.string()) })),
\t\t\t\t\tfetch: z.array(z.object({ id: z.string(), description: z.record(z.string(), z.string()) }))
\t\t\t\t}),
\t\t\t\tjsonSchema: { type: "object" }
\t\t\t}
\t\t}
\t}
}`;

const WEB_TYPERT_HOST_JS = `import { z } from "zod";
import { createTypertRemoteInfo } from "@deepseek-ai/dsh-typert-protocol/remote-info";

const $remote = createTypertRemoteInfo(${WEB_REMOTE_SPEC_CODE}, z);

export const TYPERT = {
\tpackage: "@deepseek-ai/dsh-web",
\tface: "host",
\tschemas: [],
\tget invocations() { return $remote.descriptors; },
\tmodel: { services: [], events: [], objects: [] }
};
`;

const WEB_TYPERT_REMOTE_CLIENT_JS = `import { z } from "zod";
import { createTypertRemoteInfo } from "@deepseek-ai/dsh-typert-protocol/remote-info";

export const TYPERT_REMOTE = createTypertRemoteInfo(${WEB_REMOTE_SPEC_CODE}, z);
export default TYPERT_REMOTE;
`;

const MCP_MANAGER_REMOTE_SPEC_CODE = `{
\tpackage: "@deepseek-ai/dsh-mcp-manager",
\tmethods: {
\t\t"mcpManager/watch": {
\t\t\tservice: "mcpManager",
\t\t\tdescription: "Yield the current MCP status snapshot, then every change until cancellation.",
\t\t\tmode: "stream",
\t\t\tinvocation: { kind: "direct" },
\t\t\tparameters: [],
\t\t\tcancellation: { parameter: "signal" },
\t\t\tresult: {
\t\t\t\tmode: "strict",
\t\t\t\ttypeSymbol: "@deepseek-ai/dsh-mcp-manager/types#McpStatusSnapshot",
\t\t\t\tcreate: () => z.object({ servers: z.array(z.any()) }),
\t\t\t\tjsonSchema: { type: "object" }
\t\t\t}
\t\t},
\t\t"mcpManager/restart": {
\t\t\tservice: "mcpManager",
\t\t\tdescription: "Restart a configured or plugin-contributed MCP server by name.",
\t\t\tinvocation: { kind: "direct" },
\t\t\tparameters: [
\t\t\t\t{
\t\t\t\t\tname: "name",
\t\t\t\t\tsource: "json",
\t\t\t\t\tcodec: {
\t\t\t\t\t\tmode: "strict",
\t\t\t\t\t\ttypeSymbol: "@deepseek-ai/dsh-mcp-manager#mcpManager/restart:name",
\t\t\t\t\t\tcreate: () => z.string(),
\t\t\t\t\t\tjsonSchema: { type: "string" }
\t\t\t\t\t},
\t\t\t\t\tstrictCodec: {
\t\t\t\t\t\tmode: "strict",
\t\t\t\t\t\ttypeSymbol: "@deepseek-ai/dsh-mcp-manager#mcpManager/restart:name",
\t\t\t\t\t\tcreate: () => z.string(),
\t\t\t\t\t\tjsonSchema: { type: "string" }
\t\t\t\t\t}
\t\t\t\t}
\t\t\t],
\t\t\tcancellation: { parameter: "signal" },
\t\t\tresult: {
\t\t\t\tmode: "strict",
\t\t\t\ttypeSymbol: "@deepseek-ai/dsh-mcp-manager/types#McpServerDiagnostic",
\t\t\t\tcreate: () => z.any(),
\t\t\t\tjsonSchema: { type: "object" }
\t\t\t}
\t\t},
\t\t"mcpManager/probe": {
\t\t\tservice: "mcpManager",
\t\t\tdescription: "Probe a server configuration without writing Settings or mounting a plugin.",
\t\t\timplementation: "probeFromClient",
\t\t\tinvocation: { kind: "direct" },
\t\t\tparameters: [
\t\t\t\t{
\t\t\t\t\tname: "request",
\t\t\t\t\tsource: "json",
\t\t\t\t\tcodec: {
\t\t\t\t\t\tmode: "strict",
\t\t\t\t\t\ttypeSymbol: "@deepseek-ai/dsh-mcp-manager/types#McpProbeRequest",
\t\t\t\t\t\tcreate: () => z.any(),
\t\t\t\t\t\tjsonSchema: { type: "object" }
\t\t\t\t\t},
\t\t\t\t\tstrictCodec: {
\t\t\t\t\t\tmode: "strict",
\t\t\t\t\t\ttypeSymbol: "@deepseek-ai/dsh-mcp-manager/types#McpProbeRequest",
\t\t\t\t\t\tcreate: () => z.any(),
\t\t\t\t\t\tjsonSchema: { type: "object" }
\t\t\t\t\t}
\t\t\t\t}
\t\t\t],
\t\t\tcancellation: { parameter: "signal" },
\t\t\tresult: {
\t\t\t\tmode: "strict",
\t\t\t\ttypeSymbol: "@deepseek-ai/dsh-mcp-manager/types#McpProbeResult",
\t\t\t\tcreate: () => z.any(),
\t\t\t\tjsonSchema: { type: "object" }
\t\t\t}
\t\t}
\t}
}`;

const MCP_MANAGER_TYPERT_HOST_JS = `import { z } from "zod";
import { createTypertRemoteInfo } from "@deepseek-ai/dsh-typert-protocol/remote-info";

const $remote = createTypertRemoteInfo(${MCP_MANAGER_REMOTE_SPEC_CODE}, z);

export const TYPERT = {
\tpackage: "@deepseek-ai/dsh-mcp-manager",
\tface: "host",
\tschemas: [],
\tget invocations() { return $remote.descriptors; },
\tmodel: { services: [], events: [], objects: [] }
};
`;

const MCP_MANAGER_TYPERT_REMOTE_CLIENT_JS = `import { z } from "zod";
import { createTypertRemoteInfo } from "@deepseek-ai/dsh-typert-protocol/remote-info";

export const TYPERT_REMOTE = createTypertRemoteInfo(${MCP_MANAGER_REMOTE_SPEC_CODE}, z);
export default TYPERT_REMOTE;
`;

const INSTALLED_BIN_JS = `#!/usr/bin/env node
/**
 * Installed CLI entry for disk launchers and embedded runtimes.
 * @module @deepseek-ai/dsh/installed-bin
 */
import { realpathSync } from "node:fs";
import { pathToFileURL } from "node:url";

/**
 * Run the CLI in the importing carrier's module tree.
 * @param options - Installation-owned runtime options.
 * @returns Settlement of the selected command.
 */
export async function runCli(options) {
\tconst cli = await import("./bin.js");
\tawait cli.runCli(options);
}

if (import.meta.main) {
\tconst entry = process.platform === "win32" ? pathToFileURL(realpathSync.native(import.meta.filename)).href : import.meta.url;
\tif (entry === import.meta.url) await runCli();
\telse {
\t\tconst canonical = await import(entry);
\t\tawait canonical.runCli();
\t}
}
`;

/**
 * Synchronizes the 5 upstream DeepSeek Harness commits from `0.2.2-alpha.3` -> `master` HEAD (`8bd0733`):
 * 1. Web Search & Fetch Settings Split (#7565)
 * 2. SDK Team Mode (#7773)
 * 3. MCP Manager Core (#3372)
 * 4. Desktop Update Channels (#7495) & Windows CLI 8.3 Short-Path Recovery (#7709)
 * 5. Cordis & Vendor Dependency Upgrades (#7790)
 */
export function applyDshUpstreamSync(rootDir = process.cwd()): void {
  const assetsDir = path.resolve(rootDir, 'src/utils/upstream-sync-assets');
  const nmScopeDir = path.join(rootDir, 'node_modules/@deepseek-ai');
  if (!fs.existsSync(nmScopeDir) || !fs.existsSync(assetsDir)) return;

  let installedDshVersion = '0.2.2-rc.5';
  try {
    const dshPkgJson = JSON.parse(
      fs.readFileSync(path.join(nmScopeDir, 'dsh/package.json'), 'utf8'),
    );
    if (typeof dshPkgJson?.version === 'string' && dshPkgJson.version.length > 0) {
      installedDshVersion = dshPkgJson.version;
    }
  } catch {
    // Fallback to 0.2.2-rc.5
  }

  // 2026-12-16（0.3.0 升级）：官方已原生提供 dsh-web-app 组合 + 原生
  // dsh-client-ui-settings-web-search；#7565 三资产与 dsh-web 全量替换仅在
  // 0.2.x 安装上继续兜底，0.3+ 一律跳过，避免 fork 旧 bundle 覆盖官方新实现。
  const isDsh030Plus = /^0\.[3-9]/.test(installedDshVersion);

  // =========================================================================
  // 1. Web Search & Fetch Settings Split (#7565)
  // =========================================================================
  const dshBasePatchPath = path.join(nmScopeDir, 'dsh-base/cordis.patch.yml');
  if (fs.existsSync(dshBasePatchPath)) {
    const raw = fs.readFileSync(dshBasePatchPath, 'utf8');
    if (raw.includes('searchProvider: deepseek-official')) {
      fs.writeFileSync(
        dshBasePatchPath,
        raw.replace('searchProvider: deepseek-official', 'searchProvider: deepseek-search-api'),
        'utf8',
      );
    }
  }

  const dshWebDir = path.join(nmScopeDir, 'dsh-web');
  const dshWebIndexPath = path.join(dshWebDir, 'lib/index.js');
  const dshWebAssetPath = path.join(assetsDir, 'dsh-web-index.js');
  if (!isDsh030Plus && fs.existsSync(dshWebDir) && fs.existsSync(dshWebAssetPath)) {
    const existingWebCode = fs.existsSync(dshWebIndexPath)
      ? fs.readFileSync(dshWebIndexPath, 'utf8')
      : '';
    if (!existingWebCode.includes('listProviders')) {
      fs.copyFileSync(dshWebAssetPath, dshWebIndexPath);
      fs.writeFileSync(path.join(dshWebDir, 'lib/typert.host.js'), WEB_TYPERT_HOST_JS, 'utf8');
      fs.writeFileSync(
        path.join(dshWebDir, 'lib/typert.remote-client.js'),
        WEB_TYPERT_REMOTE_CLIENT_JS,
        'utf8',
      );
      const pkgPath = path.join(dshWebDir, 'package.json');
      if (fs.existsSync(pkgPath)) {
        const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
        pkg.exports = {
          ...pkg.exports,
          '.': {
            types: './lib/types/index.d.ts',
            default: './lib/index.js',
          },
          './typert': {
            default: './lib/typert.host.js',
          },
          './remote': {
            default: './lib/typert.remote-client.js',
          },
        };
        if (!pkg.dependencies?.['@deepseek-ai/dsh-typert']) {
          pkg.dependencies = {
            ...pkg.dependencies,
            '@deepseek-ai/dsh-typert': installedDshVersion,
          };
        }
        fs.writeFileSync(pkgPath, JSON.stringify(pkg, null, 2) + '\n', 'utf8');
      }
    }
  }

  // Patch localized provider descriptions on web provider packages
  const webDeepSeekApiIndex = path.join(nmScopeDir, 'dsh-web-deepseek-api/lib/index.js');
  if (fs.existsSync(webDeepSeekApiIndex)) {
    let code = fs.readFileSync(webDeepSeekApiIndex, 'utf8');
    if (!code.includes('SEARCH_PROVIDER_DESCRIPTION')) {
      const descDecls = `const SEARCH_PROVIDER_DESCRIPTION = {
\ten: "Search the web with DeepSeek Search API",
\tzh: "使用 DeepSeek 搜索 API 搜索网页",
\tja: "DeepSeek 検索 API でウェブを検索します",
\tes: "Buscar en la web con la API de búsqueda de DeepSeek",
\tfr: "Rechercher sur le Web avec l’API de recherche DeepSeek",
\tde: "Mit der DeepSeek-Such-API im Web suchen",
\tru: "Искать в интернете через API поиска DeepSeek",
\tpt: "Pesquisar na web com a API de pesquisa DeepSeek"
};
const FETCH_PROVIDER_DESCRIPTION = {
\ten: "Fetch and extract web pages with DeepSeek Fetch API",
\tzh: "使用 DeepSeek 网页读取 API 获取并提取网页内容",
\tja: "DeepSeek 取得 API でウェブページを取得して抽出します",
\tes: "Obtener y extraer páginas web con la API de obtención de DeepSeek",
\tfr: "Récupérer et extraire des pages Web avec l’API de récupération DeepSeek",
\tde: "Webseiten mit der DeepSeek-Abruf-API abrufen und extrahieren",
\tru: "Получать и извлекать веб-страницы через API загрузки DeepSeek",
\tpt: "Buscar e extrair páginas da web com a API de obtenção DeepSeek"
};
`;
      code = code.replace(
        'function apply(ctx, config) {',
        descDecls + 'function apply(ctx, config) {',
      );
      code = code.replace(
        'ctx.web.registerSearchProvider({\n\t\tid: searchApi.id,',
        'ctx.web.registerSearchProvider({\n\t\tid: searchApi.id,\n\t\tdescription: SEARCH_PROVIDER_DESCRIPTION,',
      );
      code = code.replace(
        'ctx.web.registerFetchProvider({\n\t\tid: fetchApi.id,',
        'ctx.web.registerFetchProvider({\n\t\tid: fetchApi.id,\n\t\tdescription: FETCH_PROVIDER_DESCRIPTION,',
      );
      fs.writeFileSync(webDeepSeekApiIndex, code, 'utf8');
    }
  }

  const webFetchHttpIndex = path.join(nmScopeDir, 'dsh-web-fetch-http/lib/index.js');
  if (fs.existsSync(webFetchHttpIndex)) {
    let code = fs.readFileSync(webFetchHttpIndex, 'utf8');
    if (!code.includes('LOCAL_FETCH_PROVIDER_DESCRIPTION')) {
      const descDecl = `const LOCAL_FETCH_PROVIDER_DESCRIPTION = {
\ten: "Fetch HTTP(S) URLs directly from this machine",
\tzh: "直接从本机请求 HTTP(S) 网页",
\tja: "このマシンから直接 HTTP(S) URL を取得します",
\tes: "Obtener URL HTTP(S) directamente desde este equipo",
\tfr: "Récupérer les URL HTTP(S) directement depuis cette machine",
\tde: "HTTP(S)-URLs direkt von diesem Gerät abrufen",
\tru: "Загружать URL-адреса HTTP(S) напрямую с этого компьютера",
\tpt: "Buscar URLs HTTP(S) diretamente desta máquina"
};
`;
      code = code.replace(
        'var HttpFetchProvider = class {',
        descDecl +
          'var HttpFetchProvider = class {\n\tdescription = LOCAL_FETCH_PROVIDER_DESCRIPTION;',
      );
      fs.writeFileSync(webFetchHttpIndex, code, 'utf8');
    }
  }

  const webSearchDeepSeekIndex = path.join(nmScopeDir, 'dsh-web-search-deepseek/lib/index.js');
  if (fs.existsSync(webSearchDeepSeekIndex)) {
    let code = fs.readFileSync(webSearchDeepSeekIndex, 'utf8');
    if (!code.includes('DEEPSEEK_PROVIDER_DESCRIPTION')) {
      const descDecl = `const DEEPSEEK_PROVIDER_DESCRIPTION = {
\ten: "Search the web via DeepSeek API with built-in search grounding",
\tzh: "通过带内置搜索能力的 DeepSeek API 搜索网页",
\tja: "検索グラウンディング内蔵の DeepSeek API でウェブを検索します",
\tes: "Buscar en la web mediante la API de DeepSeek con búsqueda integrada",
\tfr: "Rechercher sur le Web via l’API DeepSeek avec recherche intégrée",
\tde: "Mit der DeepSeek-API mit integrierter Websuche suchen",
\tru: "Искать в интернете через API DeepSeek со встроенным поиском",
\tpt: "Pesquisar na web via API DeepSeek com pesquisa integrada"
};
`;
      code = code.replace(
        'function apply(ctx, config) {',
        descDecl + 'function apply(ctx, config) {',
      );
      code = code.replace(
        'ctx.web.registerSearchProvider({\n\t\tid: provider.id,',
        'ctx.web.registerSearchProvider({\n\t\tid: provider.id,\n\t\tdescription: DEEPSEEK_PROVIDER_DESCRIPTION,',
      );
      fs.writeFileSync(webSearchDeepSeekIndex, code, 'utf8');
    }
  }

  const uiSettingsWebSearchDir = path.join(nmScopeDir, 'dsh-client-ui-settings-web-search');
  const uiSettingsWebSearchClient = path.join(uiSettingsWebSearchDir, 'lib/client.js');
  const uiSettingsWebSearchAsset = path.join(assetsDir, 'ui-settings-web-search-client.js');
  if (!isDsh030Plus && fs.existsSync(uiSettingsWebSearchDir) && fs.existsSync(uiSettingsWebSearchAsset)) {
    const existingWebSearchCode = fs.existsSync(uiSettingsWebSearchClient)
      ? fs.readFileSync(uiSettingsWebSearchClient, 'utf8')
      : '';
    if (!existingWebSearchCode.includes('fetchProvider')) {
      fs.copyFileSync(uiSettingsWebSearchAsset, uiSettingsWebSearchClient);
      const localeDir = path.join(uiSettingsWebSearchDir, 'locale');
      fs.mkdirSync(localeDir, { recursive: true });
      for (const [fileName, data] of Object.entries(WEB_SEARCH_LOCALES)) {
        fs.writeFileSync(path.join(localeDir, fileName), JSON.stringify(data, null, 2) + '\n', 'utf8');
      }
    }
  }

  // =========================================================================
  // 1b. Session-stats pills: always show the full reading on hover.
  // Upstream gates the pill tooltip behind onlyWhenClipped (ellipsis), which
  // hides the hover reading entirely when the label fits — restore it.
  // Handles both the formatted (rc.1) and minified (rc.3+) bundle shapes.
  // =========================================================================
  const chatClientPath = path.join(nmScopeDir, 'dsh-client-ui-chat/lib/client.js');
  if (fs.existsSync(chatClientPath)) {
    let code = fs.readFileSync(chatClientPath, 'utf8');
    if (code.includes('onlyWhenClipped: true')) {
      code = code.replace('onlyWhenClipped: true', 'onlyWhenClipped: false');
      fs.writeFileSync(chatClientPath, code, 'utf8');
    } else if (code.includes('onlyWhenClipped:true') && !code.includes('onlyWhenClipped:false')) {
      code = code.replace('onlyWhenClipped:true', 'onlyWhenClipped:false');
      fs.writeFileSync(chatClientPath, code, 'utf8');
    }
  }

  // =========================================================================
  // 1c. Luminex presets in the stock theme picker (settings → appearance):
  // register preset-2/3 in BUILTIN_THEMES, append appearance cubes, and add
  // the zh/en labels — so the rc.1 theme choices are selectable again.
  // =========================================================================
  const themeClientPath = path.join(nmScopeDir, 'dsh-client-ui-theme/lib/client.js');
  if (fs.existsSync(themeClientPath)) {
    let code = fs.readFileSync(themeClientPath, 'utf8');
    let changed = false;

    // Registry: preset-2/3 must exist as theme definitions.
    if (!code.includes('id:`preset-2`')) {
      const builtinAnchor =
        'Object.freeze({id:`dark`,colorScheme:`dark`,tokens:Object.freeze({})})]);';
      if (code.includes(builtinAnchor)) {
        code = code.replace(
          builtinAnchor,
          'Object.freeze({id:`dark`,colorScheme:`dark`,tokens:Object.freeze({})}),' +
            'Object.freeze({id:`preset-2`,colorScheme:`light`,tokens:Object.freeze({})}),' +
            'Object.freeze({id:`preset-3`,colorScheme:`light`,tokens:Object.freeze({})})]);',
        );
        changed = true;
      }
    }
    // Picker cubes are owned by patchThemeClient() in dsh-client-patches.ts
    // (it rewrites the whole CUBES array + AppearanceRow); do not touch CUBES
    // here or its anchor stops matching.
    // zh/en labels.
    if (!code.includes('"appearance.preset2"')) {
      const zhAnchor = '"appearance.system":`跟随系统`,';
      if (code.includes(zhAnchor)) {
        code = code.replace(
          zhAnchor,
          zhAnchor +
            '"appearance.preset2":`极简橙`,' +
            '"appearance.preset3":`液态玻璃`,',
        );
        changed = true;
      }
      const enAnchor = '"appearance.system":`System`,';
      if (code.includes(enAnchor)) {
        code = code.replace(
          enAnchor,
          enAnchor +
            '"appearance.preset2":`Minimal Orange`,' +
            '"appearance.preset3":`Liquid Glass`,',
        );
        changed = true;
      }
    }
    // Upgrade: preset-3 was renamed from '预设 3' to 液态玻璃 (Liquid Glass) —
    // the display name lives in the upstream locale table, so already-patched
    // bundles need the same rename in place.
    if (code.includes('"appearance.preset3":`预设 3`,')) {
      code = code.replace('"appearance.preset3":`预设 3`,', '"appearance.preset3":`液态玻璃`,');
      changed = true;
    }
    if (code.includes('"appearance.preset3":`Preset 3`,')) {
      code = code.replace('"appearance.preset3":`Preset 3`,', '"appearance.preset3":`Liquid Glass`,');
      changed = true;
    }
    // Performance: strip universal *, :before, :after corner-shape superellipse & body * universal custom-property recalculation
    if (code.includes('*,:before,:after{corner-shape:var(--dsw-corner-shape)}')) {
      code = code.replace('*,:before,:after{corner-shape:var(--dsw-corner-shape)}', '');
      changed = true;
    }
    if (code.includes('body,body *{--dsw-elevation-stroke:')) {
      code = code.replace('body,body *{--dsw-elevation-stroke:', 'body{--dsw-elevation-stroke:');
      changed = true;
    }
    if (code.includes('@supports not selector(::-webkit-scrollbar){body,body *{')) {
      code = code.replace(
        '@supports not selector(::-webkit-scrollbar){body,body *{',
        '@supports not selector(::-webkit-scrollbar){body{',
      );
      changed = true;
    }
    // Persist preset-2/3 across adopt() when backend schema only accepts light/dark/system.
    // V2: validate the restored choice against the live theme registry — a stale
    // id (e.g. preset-1, removed by the CSS strip) used to crash buildSnapshot
    // and dead-lock every UI plugin behind the theme service. Stale ids heal to
    // preset-2 and the saved choice is rewritten so the next boot is clean.
    const adoptOrig =
      'this.preference=section.preference;this.fontSizes=fontSizes;this.fontFamilies=fontFamilies;this.publish()';
    const adoptPatched =
      'const savedPref=(()=>{try{const raw=typeof window!=="undefined"?window.localStorage?.getItem("dsh_harness_theme_choice"):null;if(!raw)return"preset-2";const ch=JSON.parse(raw);if(ch?.id){const known=ch.id==="system"||!Array.isArray(this.themes)||this.themes.some(t=>t.id===ch.id);if(known)return ch.id;try{window.localStorage.setItem("dsh_harness_theme_choice",JSON.stringify({mode:"preset",id:"preset-2"}))}catch{}return"preset-2"}return section.preference}catch{}return section.preference})();this.preference=savedPref;this.fontSizes=fontSizes;this.fontFamilies=fontFamilies;this.publish()';
    const adoptPatchedV1 =
      'const savedPref=(()=>{try{const raw=typeof window!=="undefined"?window.localStorage?.getItem("dsh_harness_theme_choice"):null;if(!raw)return"preset-2";const ch=JSON.parse(raw);if(ch?.id)return ch.id}catch{}return section.preference})();this.preference=savedPref;this.fontSizes=fontSizes;this.fontFamilies=fontFamilies;this.publish()';
    if (code.includes(adoptPatchedV1)) {
      code = code.replace(adoptPatchedV1, adoptPatched);
      changed = true;
    } else if (code.includes(adoptOrig)) {
      code = code.replace(adoptOrig, adoptPatched);
      changed = true;
    }
    const setThemeOrig =
      'this.preference=id;if(isThemePreference(id))this.write(()=>this.host.set(THEME_PREFERENCE_FIELD,id));this.publish()';
    const setThemePatched =
      'this.preference=id;try{if(typeof window!=="undefined"&&window.localStorage){window.localStorage.setItem("dsh_harness_theme_choice",JSON.stringify({mode:String(id).startsWith("preset-")?"preset":"stock",id}))}}catch{}if(isThemePreference(id))this.write(()=>this.host.set(THEME_PREFERENCE_FIELD,id));this.publish()';
    if (code.includes(setThemeOrig)) {
      code = code.replace(setThemeOrig, setThemePatched);
      changed = true;
    }
    // V2: shape-whitelist the boot preference — arbitrary ids (stale presets)
    // are rejected here; the registry validation in adopt() and the buildSnapshot
    // fallback are the real truth sources.
    const bootOrig =
      'function bootstrapPreference(){if(typeof document===`undefined`)return DEFAULT_PREFERENCE;const preference=document.documentElement.dataset.dsThemeSource;return isThemePreference(preference)?preference:DEFAULT_PREFERENCE}';
    const bootPatched =
      'function bootstrapPreference(){if(typeof document===`undefined`)return DEFAULT_PREFERENCE;try{const raw=window.localStorage?.getItem("dsh_harness_theme_choice");if(!raw)return`preset-2`;const ch=JSON.parse(raw);if(typeof ch?.id===`string`&&/^(light|dark|system|preset-[0-9]+)$/.test(ch.id))return ch.id}catch{}return`preset-2`}';
    const bootPatchedV1 =
      'function bootstrapPreference(){if(typeof document===`undefined`)return DEFAULT_PREFERENCE;try{const raw=window.localStorage?.getItem("dsh_harness_theme_choice");if(!raw)return`preset-2`;const ch=JSON.parse(raw);if(typeof ch?.id===`string`&&ch.id.length>0)return ch.id}catch{}return`preset-2`}';
    if (code.includes(bootPatchedV1)) {
      code = code.replace(bootPatchedV1, bootPatched);
      changed = true;
    } else if (code.includes(bootOrig)) {
      code = code.replace(bootOrig, bootPatched);
      changed = true;
    }
    // V3 2026-12-15: 默认主题回归官方 stock——localStorage 为空时不再兜底
    // preset-2，改用持久化的 settings 偏好（light/dark/system；preset 只活在
    // localStorage，从不写入 settings），未知 id 也直接落回 settings 偏好。
    const adoptPatchedV3 =
      'const savedPref=(()=>{try{const raw=typeof window!=="undefined"?window.localStorage?.getItem("dsh_harness_theme_choice"):null;if(!raw)return section.preference;const ch=JSON.parse(raw);if(ch?.id){const known=ch.id==="system"||!Array.isArray(this.themes)||this.themes.some(t=>t.id===ch.id);if(known)return ch.id;return section.preference}return section.preference}catch{}return section.preference})();this.preference=savedPref;this.fontSizes=fontSizes;this.fontFamilies=fontFamilies;this.publish()';
    if (code.includes(adoptPatched)) {
      code = code.replace(adoptPatched, adoptPatchedV3);
      changed = true;
    }
    const bootPatchedV3 =
      'function bootstrapPreference(){if(typeof document===`undefined`)return DEFAULT_PREFERENCE;try{const raw=window.localStorage?.getItem("dsh_harness_theme_choice");if(!raw)return DEFAULT_PREFERENCE;const ch=JSON.parse(raw);if(typeof ch?.id===`string`&&/^(light|dark|system|preset-[0-9]+)$/.test(ch.id))return ch.id}catch{}return DEFAULT_PREFERENCE}';
    if (code.includes(bootPatched)) {
      code = code.replace(bootPatched, bootPatchedV3);
      changed = true;
    }
    if (changed) {
      fs.writeFileSync(themeClientPath, code, 'utf8');
    }
  }

  // =========================================================================
  // 2. MCP Manager Core (#3372)
  // =========================================================================
  const mcpClientDir = path.join(nmScopeDir, 'dsh-mcp-client');
  const mcpClientIndex = path.join(mcpClientDir, 'lib/index.js');
  const mcpClientAsset = path.join(assetsDir, 'dsh-mcp-client-index.js');
  if (fs.existsSync(mcpClientDir) && fs.existsSync(mcpClientAsset)) {
    const existingMcpClient = fs.existsSync(mcpClientIndex)
      ? fs.readFileSync(mcpClientIndex, 'utf8')
      : '';
    if (!existingMcpClient.includes('probeServer')) {
      fs.copyFileSync(mcpClientAsset, mcpClientIndex);
    }
  }

  const mcpManagerDir = path.join(nmScopeDir, 'dsh-mcp-manager');
  const mcpManagerPkgFile = path.join(mcpManagerDir, 'package.json');
  const mcpManagerAsset = path.join(assetsDir, 'dsh-mcp-manager-index.js');
  const hasNativeMcpManager = (() => {
    if (!fs.existsSync(mcpManagerPkgFile)) return false;
    try {
      const pkg = JSON.parse(fs.readFileSync(mcpManagerPkgFile, 'utf8'));
      return pkg.private !== true && fs.existsSync(path.join(mcpManagerDir, 'lib/index.js'));
    } catch {
      return false;
    }
  })();

  if (!hasNativeMcpManager && fs.existsSync(mcpManagerAsset)) {
    fs.mkdirSync(path.join(mcpManagerDir, 'lib'), { recursive: true });
    fs.mkdirSync(path.join(mcpManagerDir, 'locale'), { recursive: true });
    fs.copyFileSync(mcpManagerAsset, path.join(mcpManagerDir, 'lib/index.js'));
    fs.writeFileSync(
      path.join(mcpManagerDir, 'lib/typert.host.js'),
      MCP_MANAGER_TYPERT_HOST_JS,
      'utf8',
    );
    fs.writeFileSync(
      path.join(mcpManagerDir, 'lib/typert.remote-client.js'),
      MCP_MANAGER_TYPERT_REMOTE_CLIENT_JS,
      'utf8',
    );
    for (const [fileName, data] of Object.entries(MCP_MANAGER_LOCALES)) {
      fs.writeFileSync(
        path.join(mcpManagerDir, 'locale', fileName),
        JSON.stringify(data, null, 2) + '\n',
        'utf8',
      );
    }
    const mcpManagerPkg = {
      name: '@deepseek-ai/dsh-mcp-manager',
      description: 'Unified MCP server manager across Settings and plugin contributors',
      version: installedDshVersion,
      private: true,
      type: 'module',
      dsh: {
        category: 'other',
        locales: {
          zh: './locale/zh.json',
          en: './locale/en.json',
          ja: './locale/ja.json',
          es: './locale/es.json',
          fr: './locale/fr.json',
          de: './locale/de.json',
          ru: './locale/ru.json',
          pt: './locale/pt.json',
        },
      },
      exports: {
        '.': {
          default: './lib/index.js',
        },
        './typert': {
          default: './lib/typert.host.js',
        },
        './remote': {
          default: './lib/typert.remote-client.js',
        },
      },
      dependencies: {
        '@deepseek-ai/cordis': '^4.1.0',
        '@deepseek-ai/dsh-mcp-client': installedDshVersion,
        '@deepseek-ai/dsh-settings': installedDshVersion,
        '@deepseek-ai/dsh-typert': installedDshVersion,
        '@deepseek-ai/schemastery': '~3.19.0',
      },
    };
    fs.writeFileSync(
      mcpManagerPkgFile,
      JSON.stringify(mcpManagerPkg, null, 2) + '\n',
      'utf8',
    );
  }

  // Register mcp-manager in dsh-web-app
  const webAppPatchPath = path.join(nmScopeDir, 'dsh-web-app/cordis.patch.yml');
  if (fs.existsSync(webAppPatchPath)) {
    const raw = fs.readFileSync(webAppPatchPath, 'utf8');
    if (!raw.includes("name: '@deepseek-ai/dsh-mcp-manager'")) {
      const target = `    - id: message-feedback\n      name: '@deepseek-ai/dsh-message-feedback'\n      config:\n        maxNoteBytes: 8192`;
      const replacement = `${target}\n    - id: mcp-manager\n      name: '@deepseek-ai/dsh-mcp-manager'`;
      if (raw.includes(target)) {
        fs.writeFileSync(webAppPatchPath, raw.replace(target, replacement), 'utf8');
      }
    }
  }

  const webAppPkgPath = path.join(nmScopeDir, 'dsh-web-app/package.json');
  if (fs.existsSync(webAppPkgPath)) {
    const pkg = JSON.parse(fs.readFileSync(webAppPkgPath, 'utf8'));
    if (pkg.dependencies?.['@deepseek-ai/dsh-mcp-manager'] !== installedDshVersion) {
      pkg.dependencies = {
        ...pkg.dependencies,
        '@deepseek-ai/dsh-mcp-manager': installedDshVersion,
      };
      fs.writeFileSync(webAppPkgPath, JSON.stringify(pkg, null, 2) + '\n', 'utf8');
    }
  }

  // Register forwarded events & client remote mounts in dsh-api-remotes
  const apiRemotesIndex = path.join(nmScopeDir, 'dsh-api-remotes/lib/index.js');
  if (fs.existsSync(apiRemotesIndex)) {
    let code = fs.readFileSync(apiRemotesIndex, 'utf8');
    if (!code.includes('event: "web/providers-changed"')) {
      code = code.replace(
        '{\n\t\tevent: "settings/document-updated",\n\t\tmode: "emit"\n\t},',
        '{\n\t\tevent: "mcp-manager/status",\n\t\tmode: "emit"\n\t},\n\t{\n\t\tevent: "settings/document-updated",\n\t\tmode: "emit"\n\t},\n\t{\n\t\tevent: "web/providers-changed",\n\t\tmode: "emit"\n\t},',
      );
      fs.writeFileSync(apiRemotesIndex, code, 'utf8');
    }
  }

  const apiRemotesClient = path.join(nmScopeDir, 'dsh-api-remotes/lib/client.js');
  if (fs.existsSync(apiRemotesClient)) {
    let code = fs.readFileSync(apiRemotesClient, 'utf8');
    // Remove any legacy raw-object TYPERT_REMOTE$WEB declaration if present
    code = code.replace(
      /\t\tconst TYPERT_REMOTE\$WEB = \{[\s\S]*?const TYPERT_REMOTE\$MCP_MANAGER = \{[\s\S]*?\t\t\};\n\t\t(?=async function apply\(ctx\))/,
      '',
    );
    if (!code.includes('"@deepseek-ai/dsh-web"') && !code.includes('`@deepseek-ai/dsh-web`')) {
      const webSpec = WEB_REMOTE_SPEC_CODE.replace(/\bz\./g, 'zod.');
      const mcpSpec = MCP_MANAGER_REMOTE_SPEC_CODE.replace(/\bz\./g, 'zod.');
      const mountDecls = `\t\tconst TYPERT_REMOTE$WEB = createTypertRemoteInfo(${webSpec}, zod);\n\t\tconst TYPERT_REMOTE$MCP_MANAGER = createTypertRemoteInfo(${mcpSpec}, zod);\n`;
      code = code.replace(
        'async function apply(ctx) {',
        mountDecls + '\t\tasync function apply(ctx) {',
      );
      if (!code.includes('TYPERT_REMOTE$WEB,')) {
        code = code.replace(
          'TYPERT_REMOTE$20,\n\t\t\t\t\tTYPERT_REMOTE$24\n\t\t\t\t]',
          'TYPERT_REMOTE$20,\n\t\t\t\t\tTYPERT_REMOTE$24,\n\t\t\t\t\tTYPERT_REMOTE$WEB,\n\t\t\t\t\tTYPERT_REMOTE$MCP_MANAGER\n\t\t\t\t]',
        );
      }
      fs.writeFileSync(apiRemotesClient, code, 'utf8');
    }
  }

  // Register new viewer endpoint classes in dsh-experimental-liveshare
  const liveshareIndex = path.join(nmScopeDir, 'dsh-experimental-liveshare/lib/index.js');
  if (fs.existsSync(liveshareIndex)) {
    let code = fs.readFileSync(liveshareIndex, 'utf8');
    if (!code.includes('"web/listProviders"')) {
      code = code.replace(
        '"llm/listProviders": "reader-global-read",',
        '"llm/listProviders": "reader-global-read",\n\t"web/listProviders": "owner-only",\n\t"mcpManager/probe": "owner-only",\n\t"mcpManager/restart": "owner-only",\n\t"mcpManager/watch": "owner-only",',
      );
      fs.writeFileSync(liveshareIndex, code, 'utf8');
    }
  }

  // =========================================================================
  // 3. Desktop Update Channels (#7495) & Windows CLI Short-Path Fix (#7709)
  // =========================================================================
  const uiSettingsGeneralDir = path.join(nmScopeDir, 'dsh-client-ui-settings-general');
  const uiSettingsGeneralClient = path.join(uiSettingsGeneralDir, 'lib/client.js');
  const uiSettingsGeneralAsset = path.join(assetsDir, 'ui-settings-general-client.js');
  if (!isDsh030Plus && fs.existsSync(uiSettingsGeneralDir) && fs.existsSync(uiSettingsGeneralAsset)) {
    const existingGeneral = fs.existsSync(uiSettingsGeneralClient)
      ? fs.readFileSync(uiSettingsGeneralClient, 'utf8')
      : '';
    if (!existingGeneral.includes('DesktopChannelRow')) {
      fs.copyFileSync(uiSettingsGeneralAsset, uiSettingsGeneralClient);
    }
  }

  const clientRunnerPath = path.join(nmScopeDir, 'dsh-cordis-client-runner/lib/client.js');
  if (fs.existsSync(clientRunnerPath)) {
    let code = fs.readFileSync(clientRunnerPath, 'utf8');
    if (!code.includes('DesktopChannelRow')) {
      code = code.replace(
        'const CLIENT_SLOT_API = [',
        `const CLIENT_SLOT_API = [
\t\t\t{
\t\t\t\tkey: "DesktopChannelRow",
\t\t\t\tkind: "single",
\t\t\t\tscope: "root",
\t\t\t\tsummary: "Release channel selector row inside General settings.",
\t\t\t\tdoc: "Release channel selector row inside General settings.",
\t\t\t\tregisterOptions: [],
\t\t\t\townerProps: []
\t\t\t},
\t\t\t{
\t\t\t\tkey: "DesktopChannelToast",
\t\t\t\tkind: "single",
\t\t\t\tscope: "root",
\t\t\t\tsummary: "Update toast banner on the application shell.",
\t\t\t\tdoc: "Update toast banner on the application shell.",
\t\t\t\tregisterOptions: [],
\t\t\t\townerProps: []
\t\t\t},`,
      );
      fs.writeFileSync(clientRunnerPath, code, 'utf8');
    }
  }

  const dshDir = path.join(nmScopeDir, 'dsh');
  if (fs.existsSync(dshDir)) {
    const installedBinPath = path.join(dshDir, 'lib/installed-bin.js');
    if (!fs.existsSync(installedBinPath)) {
      fs.writeFileSync(installedBinPath, INSTALLED_BIN_JS, 'utf8');
    }
    const dshPkgPath = path.join(dshDir, 'package.json');
    if (fs.existsSync(dshPkgPath)) {
      const pkg = JSON.parse(fs.readFileSync(dshPkgPath, 'utf8'));
      pkg.exports = {
        ...pkg.exports,
        './installed-bin': {
          default: './lib/installed-bin.js',
        },
      };
      if (pkg.dependencies?.['@deepseek-ai/dsh-mcp-manager'] !== installedDshVersion) {
        pkg.dependencies = {
          ...pkg.dependencies,
          '@deepseek-ai/dsh-mcp-manager': installedDshVersion,
        };
      }
      fs.writeFileSync(dshPkgPath, JSON.stringify(pkg, null, 2) + '\n', 'utf8');
    }
  }

  // =========================================================================
  // 4. 0.2.2-rc.1 / master Update 1: Web Prompt Retry Deduplication (#7853)
  // =========================================================================
  const sessionControllerIndex = path.join(nmScopeDir, 'dsh-api-session-controller/lib/index.js');
  if (fs.existsSync(sessionControllerIndex)) {
    let code = fs.readFileSync(sessionControllerIndex, 'utf8');
    if (!code.includes('promptReceipts = /* @__PURE__ */ new WeakMap();')) {
      code = code.replace(
        'var SessionCommandController = class {\n\tctx;\n\tagents;\n\tdefaultCwd;',
        'var SessionCommandController = class {\n\tctx;\n\tagents;\n\tdefaultCwd;\n\tpromptReceipts = /* @__PURE__ */ new WeakMap();',
      );
      code = code.replace(
        'if (hasPromptRequest(agent, request.requestId)) return { accepted: true };',
        'if (this.hasPromptRequest(agent.session, request.requestId)) return { accepted: true };',
      );
      code = code.replace(
        'const admission = resolvePromptFileReceipts(request.content, (receiptId) => this.ctx.fileUploads.resolve(agent, receiptId));\n\t\tconst hasImage = admission.content.some((part) => part.type === "image");\n\t\tconst admit = async () => {',
        'const hasImage = request.content.some((part) => part.type === "image" || part.type === "file" && this.ctx.fileUploads.resolve(agent, part.receiptId)?.type === "image");\n\t\tconst admit = async () => {\n\t\t\tif (this.hasPromptRequest(agent.session, request.requestId)) return { accepted: true };\n\t\t\tconst admission = resolvePromptFileReceipts(request.content, (receiptId) => this.ctx.fileUploads.resolve(agent, receiptId));',
      );
      const hasPromptMethod = `\thasPromptRequest(session, requestId) {
\t\tlet receipts = this.promptReceipts.get(session);
\t\tif (receipts === void 0) {
\t\t\treceipts = {
\t\t\t\toffset: SessionLogOffset(0),
\t\t\t\tmessages: /* @__PURE__ */ new Set(),
\t\t\t\trequests: /* @__PURE__ */ new Set()
\t\t\t};
\t\t\tthis.promptReceipts.set(session, receipts);
\t\t}
\t\tif (receipts.requests.has(requestId)) return true;
\t\tconst events = session.snapshotEvents(receipts.offset);
\t\treceipts.offset = SessionLogOffset(receipts.offset + events.length);
\t\tfor (const event of events) {
\t\t\tif (event.seq < session.inheritedEventCount) continue;
\t\t\tconst messages = event.type === "agent/inbox/spliced" ? event.data.inserted : event.type === "user/message" ? [event.data] : [];
\t\t\tfor (const message of messages) {
\t\t\t\tif (receipts.messages.has(message.id)) continue;
\t\t\t\treceipts.messages.add(message.id);
\t\t\t\tconst source = message.source;
\t\t\t\tif ((source.kind === "user" || source.kind === "retry") && "rpcId" in source) receipts.requests.add(source.rpcId);
\t\t\t}
\t\t}
\t\treturn receipts.requests.has(requestId);
\t}
\tasync forkWorkspace(source) {`;
      code = code.replace('\tasync forkWorkspace(source) {', hasPromptMethod);
      fs.writeFileSync(sessionControllerIndex, code, 'utf8');
    }
  }

  // =========================================================================
  // 5. 0.2.2-rc.1 / master Update 2: Move Open in App into Session Menu (#7569)
  // =========================================================================
  const openInAppClient = path.join(nmScopeDir, 'dsh-client-ui-open-in-app/lib/client.js');
  if (fs.existsSync(openInAppClient)) {
    let code = fs.readFileSync(openInAppClient, 'utf8');
    if (!code.includes('registerSessionOpenWith')) {
      code = code.replace(
        `		function ContextMenuApplicationIcon({ icon }) {
			return icon.src ? (0, react_jsx_runtime.jsx)("img", {
				src: icon.src,
				width: 14,
				height: 14,
				alt: ""
			}) : (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.IconRightUpOutlineRegular, {});
		}`,
        `		function ContextMenuApplicationIcon({ icon }) {
			const [failedSource, setFailedSource] = (0, react.useState)();
			return icon.src && failedSource !== icon.src ? (0, react_jsx_runtime.jsx)("img", {
				src: icon.src,
				width: 14,
				height: 14,
				alt: "",
				draggable: false,
				onError: () => {
					setFailedSource(icon.src);
				}
			}) : (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.IconRightUpOutlineRegular, {});
		}`,
      );

      code = code.replace(
        `		function registerSessionReveal(ctx, controller, t, report) {
			ctx.effect(() => ctx.contextMenus.register({
				id: "open-in-app.reveal",
				target: "session",
				order: 500,
				observe: () => [
					controller.apps,
					ctx.sessions.list,
					ctx.locale
				],
				resolve: ({ sessionId }) => {
					const directory = ctx.sessions.list.getSnapshot().byId[sessionId]?.cwd;
					const applications = controller.apps.getSnapshot();
					const manager = applications?.find((id) => [
						"finder",
						"explorer",
						"filemanager"
					].includes(id));
					return [{
						id: "reveal",
						label: t(applications?.includes("finder") ? "menu.finder" : "menu.reveal"),
						icon: { key: "open-in-app.reveal" },
						disabled: !directory || manager === void 0,
						failureLabel: t("path.revealError"),
						...directory && manager !== void 0 ? { run: async () => {
							const outcome = await controller.launch(manager, directory);
							report(outcome.kind === "failed" ? {
								kind: "failed",
								failure: "revealError"
							} : outcome);
						} } : {}
					}];
				}
			}), "open-in-app: Session directory menu");
		}`,
        `		function registerSessionOpenWith(ctx, controller, t, report) {
			const resolve = ({ sessionId }) => {
				const directory = ctx.sessions.list.getSnapshot().byId[sessionId]?.cwd;
				const applications = (controller.apps.getSnapshot() ?? []).flatMap((id) => {
					const key = APP_LABEL_KEY[id];
					return key === void 0 ? [] : [{
						id,
						label: t(key),
						icon: \`\${OPEN_IN_APP_ICON_PREFIX_ROUTE}/\${id}\`
					}];
				});
				if (!directory || applications.length === 0) return [];
				const busy = controller.operation.getSnapshot().phase === "busy";
				return [{
					id: "openWith",
					label: t("path.open"),
					icon: { key: "open-in-app.reveal" },
					disabled: busy,
					children: applications.map((app) => ({
						id: \`app:\${app.id}\`,
						label: app.label,
						icon: {
							key: "open-in-app.application",
							src: app.icon
						},
						disabled: busy,
						run: async () => {
							const outcome = await controller.launch(app.id, directory);
							if (outcome.kind === "opened") controller.choose(app.id);
							report(outcome);
						}
					}))
				}];
			};
			for (const target of ["session", "sessionHeader"]) ctx.effect(() => ctx.contextMenus.register({
				id: "open-in-app.openWith",
				target,
				order: 500,
				...target === "sessionHeader" ? { separatorBefore: true } : {},
				observe: () => [
					controller.apps,
					controller.operation,
					ctx.sessions.list,
					ctx.locale
				],
				resolve
			}), \`open-in-app: \${target} directory menu\`);
		}`,
      );

      code = code.replace(
        'registerSessionReveal(ctx, controller, t, announcement.report);',
        'registerSessionOpenWith(ctx, controller, t, announcement.report);',
      );

      code = code.replace(
        `			function SessionOpenInAppAction(props) {
				const { sessionId, useSessions } = props;
				const cwd = useSessions((state) => state.byId[sessionId]?.cwd);
				return cwd ? (0, react.createElement)(OpenInAppAction, {
					...props,
					absolutePath: cwd
				}) : null;
			}
			ctx.slots.inject("conversation.session.header.utilities", () => ctx.slots.register({
				name: "conversation.session.header.utilities",
				id: "open-in-app",
				order: -10,
				locale: NS,
				inject: directoryInjected
			}, SessionOpenInAppAction));`,
        '',
      );
      fs.writeFileSync(openInAppClient, code, 'utf8');
    }
  }

  // =========================================================================
  // 6. 0.2.2-rc.1 / master Update 3: Paste Plain Text Shortcut (#7787)
  // =========================================================================
  const shortcutsClient = path.join(nmScopeDir, 'dsh-client-shortcuts/lib/client.js');
  if (fs.existsSync(shortcutsClient)) {
    let code = fs.readFileSync(shortcutsClient, 'utf8');
    if (!code.includes('pasteAndMatchStyle')) {
      const pastePlainEffect = `\t\t\t\tctx.effect(() => {
\t\t\t\t\tconst onKeyDown = (event) => {
\t\t\t\t\t\tif (event.defaultPrevented || event.code !== "KeyV" || !event.shiftKey) return;
\t\t\t\t\t\tconst isPrimary = this.platform === "macos" ? event.metaKey && !event.ctrlKey : event.ctrlKey && !event.metaKey;
\t\t\t\t\t\tif (!isPrimary) return;
\t\t\t\t\t\tconst active = document.activeElement;
\t\t\t\t\t\tif (!active || !(active instanceof HTMLElement || active instanceof HTMLTextAreaElement || active instanceof HTMLInputElement)) return;
\t\t\t\t\t\t// Paste and Match Style (Shift+Command+V / Ctrl+Shift+V / Option+Shift+Command+V)
\t\t\t\t\t\tdocument.execCommand?.("pasteAndMatchStyle");
\t\t\t\t\t};
\t\t\t\t\twindow.addEventListener("keydown", onKeyDown, true);
\t\t\t\t\treturn () => window.removeEventListener("keydown", onKeyDown, true);
\t\t\t\t}, "shortcuts: pasteAndMatchStyle");\n`;
      code = code.replace(
        'ctx.effect(() => ctx.locale.subscribe(() => {',
        pastePlainEffect + '\t\t\t\tctx.effect(() => ctx.locale.subscribe(() => {',
      );
      fs.writeFileSync(shortcutsClient, code, 'utf8');
    }
  }

  // =========================================================================
  // 7. 0.2.2-rc.1 / master Update 4: Subagent Catalog Names (#7697) &
  //    Repeated Fork Title Suffixes (#7472)
  // =========================================================================
  const subagentDir = path.join(nmScopeDir, 'dsh-subagent');
  const subagentIndex = path.join(subagentDir, 'lib/index.js');
  if (fs.existsSync(subagentIndex)) {
    let code = fs.readFileSync(subagentIndex, 'utf8');
    let changed = false;
    if (!code.includes('SiblingNameReservations')) {
      const namingHelpers = `//#region lib/types/names.js
const ROOT_AGENT_NAME = "lead";
const AGENT_NAME_PATTERN = /^[a-z][a-z0-9-]{0,31}$/u;
function isAgentName(value) {
\treturn AGENT_NAME_PATTERN.test(value) && value !== ROOT_AGENT_NAME;
}
function joinAgentPath(parentPath, childName) {
\treturn \`\${parentPath}/\${childName}\`;
}
function agentAddress(path, sessionId) {
\treturn \`\${path}@\${sessionId}\`;
}
function parentAgentPath(childPath) {
\tconst slash = childPath.lastIndexOf("/");
\treturn slash <= 0 ? ROOT_AGENT_NAME : childPath.slice(0, slash);
}
const subagentNameSchema = z$1.string().regex(AGENT_NAME_PATTERN).refine((value) => value !== ROOT_AGENT_NAME, { message: 'subagent name "lead" is reserved' });
var SiblingNameReservations = class {
\treservedByParent = /* @__PURE__ */ new Map();
\ttryReserve(parentSessionId, name) {
\t\tif (!isAgentName(name)) return void 0;
\t\tlet set = this.reservedByParent.get(parentSessionId);
\t\tif (set === void 0) {
\t\t\tset = /* @__PURE__ */ new Set();
\t\t\tthis.reservedByParent.set(parentSessionId, set);
\t\t}
\t\tif (set.has(name)) return void 0;
\t\tset.add(name);
\t\tlet released = false;
\t\treturn () => {
\t\t\tif (released) return;
\t\t\treleased = true;
\t\t\tset.delete(name);
\t\t\tif (set.size === 0) this.reservedByParent.delete(parentSessionId);
\t\t};
\t}
};
function catalogNames(entries) {
\tconst names = /* @__PURE__ */ new Set();
\tfor (const entry of entries) if ((entry.mode === "continuable" || entry.mode === "external") && typeof entry.name === "string") names.add(entry.name);
\treturn names;
}
//#endregion\n`;

      code = code.replace(
        'const sessionIdSchema = z$1.string();',
        namingHelpers + 'const sessionIdSchema = z$1.string();',
      );
      code = code.replace(
        'const continuableCatalogSchema = z$1.object({\n\tversion: z$1.union([z$1.literal(0), z$1.literal(1)]),\n\tchildId: sessionIdSchema,\n\tchildCreatedAt: z$1.number().int().nonnegative(),\n\tmode: z$1.literal("continuable"),\n\tlabel: z$1.string()\n}).strict();',
        'const continuableCatalogSchema = z$1.object({\n\tversion: z$1.union([z$1.literal(0), z$1.literal(1)]),\n\tchildId: sessionIdSchema,\n\tchildCreatedAt: z$1.number().int().nonnegative(),\n\tmode: z$1.literal("continuable"),\n\tlabel: z$1.string(),\n\tname: subagentNameSchema.optional()\n}).strict();',
      );
      code = code.replace(
        'const externalCatalogSchema = oneShotCatalogSchema.extend({\n\tversion: z$1.literal(2),\n\tmode: z$1.literal("external")\n});',
        'const externalCatalogSchema = oneShotCatalogSchema.extend({\n\tversion: z$1.literal(2),\n\tmode: z$1.literal("external"),\n\tname: subagentNameSchema.optional()\n});',
      );
      code = code.replace(
        'function establishCatalogChild(parent, child, descriptor) {\n\tparent.append("subagent/catalog", {\n\t\tversion: 0,\n\t\tchildId: child.id,\n\t\tchildCreatedAt: child.createdAt,\n\t\tmode: descriptor.mode,\n\t\tlabel: descriptor.label\n\t});\n}',
        'function establishCatalogChild(parent, child, descriptor, name) {\n\tparent.append("subagent/catalog", {\n\t\tversion: 0,\n\t\tchildId: child.id,\n\t\tchildCreatedAt: child.createdAt,\n\t\tmode: descriptor.mode,\n\t\tlabel: descriptor.label,\n\t\t...name === void 0 ? {} : { name }\n\t});\n}',
      );
      code = code.replace(
        'function establishExternalCatalogChild(parent, childId, label) {\n\tparent.append("subagent/catalog", {\n\t\tversion: EXTERNAL_SUBAGENT_CATALOG_VERSION,\n\t\tchildId,\n\t\tchildCreatedAt: Date.now(),\n\t\tmode: "external",\n\t\tlabel\n\t});\n}',
        'function establishExternalCatalogChild(parent, childId, label, name) {\n\tparent.append("subagent/catalog", {\n\t\tversion: EXTERNAL_SUBAGENT_CATALOG_VERSION,\n\t\tchildId,\n\t\tchildCreatedAt: Date.now(),\n\t\tmode: "external",\n\t\tlabel,\n\t\t...name === void 0 ? {} : { name }\n\t});\n}',
      );
      code = code.replace(
        'establishCatalogChild(parent.session, childHeader, descriptor);',
        'establishCatalogChild(parent.session, childHeader, descriptor, spec.name);',
      );
      code = code.replace(
        'if (spec.delivery === "parent") establishExternalCatalogChild(parent.session, activation.childId, spec.label);',
        'if (spec.delivery === "parent") establishExternalCatalogChild(parent.session, activation.childId, spec.label, spec.name);',
      );
      changed = true;
    }

    // 0.2.2-rc.3 compatibility: ensure tryReserve, agentAddress("lead/...", id), and named exports exist
    const rc3AgentAddrOrig = `function agentAddress(path, id) {\n\tif (path === "") return ROOT_AGENT_NAME;\n\treturn path ?? id;\n}`;
    const rc3AgentAddrPatched = `function agentAddress(path, id) {\n\tif (path === "") return ROOT_AGENT_NAME;\n\tif (typeof path === "string" && path.startsWith(ROOT_AGENT_NAME + "/") && typeof id === "string" && id.length > 0) return \`\${path}@\${id}\`;\n\treturn path ?? id;\n}`;
    if (code.includes(rc3AgentAddrOrig)) {
      code = code.replace(rc3AgentAddrOrig, rc3AgentAddrPatched);
      changed = true;
    }

    const rc3SiblingOrig = `var SiblingNameReservations = class {\n\tpending = /* @__PURE__ */ new Map();`;
    const rc3SiblingPatched = `var SiblingNameReservations = class {\n\tpending = /* @__PURE__ */ new Map();\n\treservedByParent = /* @__PURE__ */ new Map();\n\ttryReserve(parentSessionId, name) {\n\t\tif (!isAgentName(name)) return void 0;\n\t\tlet set = this.reservedByParent.get(parentSessionId);\n\t\tif (set === void 0) {\n\t\t\tset = /* @__PURE__ */ new Set();\n\t\t\tthis.reservedByParent.set(parentSessionId, set);\n\t\t}\n\t\tif (set.has(name)) return void 0;\n\t\tset.add(name);\n\t\tlet released = false;\n\t\treturn () => {\n\t\t\tif (released) return;\n\t\t\treleased = true;\n\t\t\tset.delete(name);\n\t\t\tif (set.size === 0) this.reservedByParent.delete(parentSessionId);\n\t\t};\n\t}`;
    if (code.includes(rc3SiblingOrig) && !code.includes('tryReserve(parentSessionId, name)')) {
      code = code.replace(rc3SiblingOrig, rc3SiblingPatched);
      changed = true;
    }

    // Deduplicate any accidental repeated export block from earlier runs
    const dupExportPrefix =
      'ROOT_AGENT_NAME, SiblingNameReservations, agentAddress, catalogNames, establishCatalogChild, establishExternalCatalogChild, isAgentName, joinAgentPath, parentAgentPath, SiblingNameReservations, agentAddress, catalogNames, establishCatalogChild, establishExternalCatalogChild, isAgentName, joinAgentPath, parentAgentPath,';
    if (code.includes(dupExportPrefix)) {
      code = code.replace(
        dupExportPrefix,
        'ROOT_AGENT_NAME, SiblingNameReservations, agentAddress, catalogNames, establishCatalogChild, establishExternalCatalogChild, isAgentName, joinAgentPath, parentAgentPath,',
      );
      changed = true;
    }

    if (!code.includes('ROOT_AGENT_NAME, SiblingNameReservations,')) {
      if (code.includes('export { AssistantOutputFold, NO_START_CAPABILITIES, ROOT_AGENT_NAME,')) {
        code = code.replace(
          'export { AssistantOutputFold, NO_START_CAPABILITIES, ROOT_AGENT_NAME,',
          'export { AssistantOutputFold, NO_START_CAPABILITIES, ROOT_AGENT_NAME, SiblingNameReservations, agentAddress, catalogNames, establishCatalogChild, establishExternalCatalogChild, isAgentName, joinAgentPath, parentAgentPath,',
        );
        changed = true;
      } else if (code.includes('export { AssistantOutputFold,')) {
        code = code.replace(
          'export { AssistantOutputFold,',
          'export { AssistantOutputFold, ROOT_AGENT_NAME, SiblingNameReservations, agentAddress, catalogNames, establishCatalogChild, establishExternalCatalogChild, isAgentName, joinAgentPath, parentAgentPath,',
        );
        changed = true;
      }
    }

    if (changed) {
      fs.writeFileSync(subagentIndex, code, 'utf8');
    }

    // Ensure @deepseek-ai/dsh-subagent/internal exists for @deepseek-ai/dsh-agent-team
    const subagentInternalPath = path.join(subagentDir, 'lib/internal.js');
    if (!fs.existsSync(subagentInternalPath)) {
      fs.writeFileSync(
        subagentInternalPath,
        `export async function steerHostSubagentPrompt(subagents, _root, targetId, content, source, signal) {\n\tif (typeof subagents?.requireManager === "function") {\n\t\treturn subagents.requireManager().deliverPrompt(targetId, content, {\n\t\t\tsource,\n\t\t\tsignal,\n\t\t\tdelivery: "steer"\n\t\t});\n\t}\n\treturn void 0;\n}\n`,
        'utf8',
      );
    }
    const subagentPkgPath = path.join(subagentDir, 'package.json');
    if (fs.existsSync(subagentPkgPath)) {
      const pkg = JSON.parse(fs.readFileSync(subagentPkgPath, 'utf8'));
      if (!pkg.exports?.['./internal']) {
        pkg.exports = {
          ...pkg.exports,
          './internal': {
            default: './lib/internal.js',
          },
        };
        fs.writeFileSync(subagentPkgPath, JSON.stringify(pkg, null, 2) + '\n', 'utf8');
      }
    }
  }

  const subagentClient = path.join(nmScopeDir, 'dsh-client-ui-subagent/lib/client.js');
  if (fs.existsSync(subagentClient)) {
    let code = fs.readFileSync(subagentClient, 'utf8');
    if (!code.includes('function entryName(entry)')) {
      code = code.replace(
        'const MENU_VIEWPORT_MARGIN = 16;',
        'function entryName(entry) {\n\t\t\treturn entry.mode === "continuable" || entry.mode === "external" ? entry.name ?? entry.id : entry.id;\n\t\t}\n\t\tconst MENU_VIEWPORT_MARGIN = 16;',
      );
      code = code.replace(
        `					const summary = summaries[entry.id];
					const label = entry.label ?? entry.id;
					const mode = external ? t("mode.external") : entry.mode === "unknown" ? t("mode.unknown") : entry.mode === "one-shot" ? t("mode.oneShot") : t("mode.continuable");
					const completed = !external && entry.activity === "inactive" && summary?.projectionValues?.subagentTiming?.lastTurnCompleted === true;
					const activity = external ? void 0 : entry.activity === "running" ? t("activity.running") : completed ? t("activity.completed") : t("activity.inactive");
					const secondary = [
						summary?.title,
						requiresOpening ? t("catalog.migrationRequired") : mode,
						activity
					].filter((value) => value !== void 0).join(" · ");`,
        `					const summary = summaries[entry.id];
					const name = entryName(entry);
					const label = entry.label || summary?.title || name;
					const mode = external ? t("mode.external") : entry.mode === "unknown" ? t("mode.unknown") : entry.mode === "one-shot" ? t("mode.oneShot") : t("mode.continuable");
					const completed = !external && entry.activity === "inactive" && summary?.projectionValues?.subagentTiming?.lastTurnCompleted === true;
					const activity = external ? void 0 : entry.activity === "running" ? t("activity.running") : completed ? t("activity.completed") : t("activity.inactive");
					const secondary = [
						entry.label ? summary?.title : void 0,
						label === name ? void 0 : name,
						requiresOpening ? t("catalog.migrationRequired") : mode,
						activity
					].filter((value) => value !== void 0).join(" · ");`,
      );
      code = code.replace(
        'const switcherDisplayTitle = currentEntry !== void 0 ? currentEntry.label ?? currentEntry.id : displayTitle;',
        'const switcherDisplayTitle = currentEntry !== void 0 ? currentEntry.label || entryName(currentEntry) : displayTitle;',
      );
      fs.writeFileSync(subagentClient, code, 'utf8');
    }
  }

  const sessionControllerClient = path.join(nmScopeDir, 'dsh-api-session-controller/lib/client.js');
  if (fs.existsSync(sessionControllerClient)) {
    let code = fs.readFileSync(sessionControllerClient, 'utf8');
    if (!code.includes('function incrementedTitle(title)')) {
      code = code.replace(
        `		function increasedForkTitle(title) {
			const ascii = /^(.*?)\\((\\d+)\\)$/u.exec(title);
			if (ascii?.[1] !== void 0 && ascii[2] !== void 0) return \`\${ascii[1]}(\${BigInt(ascii[2]) + 1n})\`;
			const fullWidth = /^(.*?)（(\\d+)）$/u.exec(title);
			if (fullWidth?.[1] !== void 0 && fullWidth[2] !== void 0) return \`\${fullWidth[1]}（\${BigInt(fullWidth[2]) + 1n}）\`;
			return \`\${title} (1)\`;
		}`,
        `		function increasedForkTitle(title, taken) {
			let next = incrementedTitle(title);
			if (taken) {
				while (taken.has(next)) next = incrementedTitle(next);
			}
			return next;
		}
		function incrementedTitle(title) {
			const ascii = /^(.*?)\\((\\d+)\\)$/u.exec(title);
			if (ascii?.[1] !== void 0 && ascii[2] !== void 0) return \`\${ascii[1]}(\${BigInt(ascii[2]) + 1n})\`;
			const fullWidth = /^(.*?)（(\\d+)）$/u.exec(title);
			if (fullWidth?.[1] !== void 0 && fullWidth[2] !== void 0) return \`\${fullWidth[1]}（\${BigInt(fullWidth[2]) + 1n}）\`;
			return \`\${title} (1)\`;
		}`,
      );
      code = code.replace(
        `				if (sourceTitle !== void 0) {
					const renamed = await this.manager.rename(childId, increasedForkTitle(sourceTitle));
					if (!renamed.ok) throw new Error(\`fork child rename failed: \${renamed.error.code}: \${renamed.error.message}\`);
				}`,
        `				if (sourceTitle !== void 0) {
					const list = this.list.getSnapshot();
					const taken = new Set(list.ids.flatMap((id) => list.byId[id]?.title ?? []));
					const renamed = await this.manager.rename(childId, increasedForkTitle(sourceTitle, taken));
					if (!renamed.ok) throw new Error(\`fork child rename failed: \${renamed.error.code}: \${renamed.error.message}\`);
				}`,
      );
      if (!code.includes('exports.increasedForkTitle = increasedForkTitle;')) {
        code = code.replace(
          'exports.scopeOf = scopeOf;',
          'exports.increasedForkTitle = increasedForkTitle;\n\t\texports.scopeOf = scopeOf;',
        );
      }
      fs.writeFileSync(sessionControllerClient, code, 'utf8');
    }
  }

  // =========================================================================
  // 8. 0.2.2-rc.1 / master Update 5: Cordis Inspector Snapshot Budget (#7425)
  // =========================================================================
  const inspectorIndex = path.join(nmScopeDir, 'dsh-experimental-inspector/lib/index.js');
  if (fs.existsSync(inspectorIndex)) {
    let code = fs.readFileSync(inspectorIndex, 'utf8');
    let modified = false;
    if (!code.includes('const SOURCE_FRAME_OVERHEAD_BYTES = 4096;')) {
      code = code.replace(
        'const MAX_TOPIC_CODE_UNITS = 128;',
        'const SOURCE_FRAME_OVERHEAD_BYTES = 4096;\nconst MAX_TOPIC_CODE_UNITS = 128;',
      );
      modified = true;
    }
    if (!code.includes('maxStatePayloadBytes')) {
      const budgetHelpers = `const MAX_TOPIC_CODE_UNITS = 128;
const STATE_RECORD_OVERHEAD_BYTES = 1024;
function maxStatePayloadBytes(maxFrameBytes) {
\treturn maxFrameBytes - SOURCE_FRAME_OVERHEAD_BYTES - STATE_RECORD_OVERHEAD_BYTES;
}
`;
      code = code.replace(
        'function resolveInspectorOptions(options = {}) {',
        budgetHelpers + 'function resolveInspectorOptions(options = {}) {',
      );
      code = code.replace(
        'if (Math.ceil(spec.maxBodyChunkBytes / 3) * 4 + 4096 > spec.maxSourceFrameBytes) throw new Error("inspector: maxSourceFrameBytes cannot carry one base64 body chunk");',
        'if (Math.ceil(spec.maxBodyChunkBytes / 3) * 4 + 4096 > spec.maxSourceFrameBytes) throw new Error("inspector: maxSourceFrameBytes cannot carry one base64 body chunk");\n\tif (maxStatePayloadBytes(spec.maxSourceFrameBytes) <= 0) throw new Error("inspector: maxSourceFrameBytes cannot carry a Cordis tree snapshot");',
      );
      code = code.replace(
        'maxBytes: spec.maxSourceFrameBytes - 4096',
        'maxBytes: maxStatePayloadBytes(spec.maxSourceFrameBytes)',
      );
      modified = true;
    }
    if (code.includes('export { Config, apply, inject, name, resolveInspectorOptions, startInspector };')) {
      code = code.replace(
        'export { Config, apply, inject, name, resolveInspectorOptions, startInspector };',
        'export { Config, MAX_TOPIC_CODE_UNITS, STATE_RECORD_OVERHEAD_BYTES, apply, inject, maxStatePayloadBytes, name, resolveInspectorOptions, startInspector };',
      );
      modified = true;
    }
    if (modified) {
      fs.writeFileSync(inspectorIndex, code, 'utf8');
    }
  }

  const inspectorClient = path.join(nmScopeDir, 'dsh-experimental-inspector/lib/client.js');
  if (fs.existsSync(inspectorClient)) {
    let code = fs.readFileSync(inspectorClient, 'utf8');
    let modified = false;
    if (!code.includes('const SOURCE_FRAME_OVERHEAD_BYTES = 4096;') && code.includes('const STATE_RECORD_OVERHEAD_BYTES = 1024;')) {
      code = code.replace(
        'const STATE_RECORD_OVERHEAD_BYTES = 1024;',
        'const SOURCE_FRAME_OVERHEAD_BYTES = 4096;\n\t\tconst STATE_RECORD_OVERHEAD_BYTES = 1024;',
      );
      modified = true;
    }
    if (!code.includes('maxStatePayloadBytes')) {
      code = code.replace(
        'const INSPECTOR_BOOTSTRAP_ROUTE = "/api/experimental-inspector/bootstrap".slice(1);',
        'const INSPECTOR_BOOTSTRAP_ROUTE = "/api/experimental-inspector/bootstrap".slice(1);\n\t\tconst STATE_RECORD_OVERHEAD_BYTES = 1024;\n\t\tfunction maxStatePayloadBytes(maxFrameBytes) {\n\t\t\treturn maxFrameBytes - SOURCE_FRAME_OVERHEAD_BYTES - STATE_RECORD_OVERHEAD_BYTES;\n\t\t}',
      );
      code = code.replace(
        'maxBytes: bootstrap.maxFrameBytes - 4096',
        'maxBytes: maxStatePayloadBytes(bootstrap.maxFrameBytes)',
      );
      modified = true;
    }
    if (modified) {
      fs.writeFileSync(inspectorClient, code, 'utf8');
    }
  }

  // =========================================================================
  // 10. dsh-superagent Bundle Integration (GitHub / Feishu / Eval / Ticket / Executor)
  // =========================================================================
  const vendorSuperagentDir = path.join(rootDir, 'vendor/dsh-superagent');
  const nmSuperagentDir = path.join(rootDir, 'node_modules/dsh-superagent');
  if (fs.existsSync(vendorSuperagentDir)) {
    fs.cpSync(vendorSuperagentDir, nmSuperagentDir, { recursive: true, force: true });

    const webAppDir = path.join(nmScopeDir, 'dsh-web-app');
    const webAppPkgPath = path.join(webAppDir, 'package.json');
    const webAppPresetsDir = path.join(webAppDir, 'presets');
    const vendorPatchPath = path.join(vendorSuperagentDir, 'cordis.patch.yml');
    if (fs.existsSync(webAppPresetsDir) && fs.existsSync(vendorPatchPath)) {
      fs.copyFileSync(vendorPatchPath, path.join(webAppPresetsDir, 'superagent.patch.yml'));
    }

    if (fs.existsSync(webAppPkgPath)) {
      const pkg = JSON.parse(fs.readFileSync(webAppPkgPath, 'utf8'));
      let changed = false;
      const patches: string[] = pkg.dsh?.bundle?.patch ?? [];
      if (!patches.includes('./presets/superagent.patch.yml')) {
        pkg.dsh = {
          ...pkg.dsh,
          bundle: {
            ...pkg.dsh?.bundle,
            patch: [...patches, './presets/superagent.patch.yml'],
          },
        };
        changed = true;
      }
      if (pkg.dependencies?.['dsh-superagent'] !== '0.1.0') {
        pkg.dependencies = {
          ...pkg.dependencies,
          'dsh-superagent': '0.1.0',
        };
        changed = true;
      }
      if (changed) {
        fs.writeFileSync(webAppPkgPath, JSON.stringify(pkg, null, 2) + '\n', 'utf8');
      }
    }

    const dshPkgPath = path.join(nmScopeDir, 'dsh/package.json');
    if (fs.existsSync(dshPkgPath)) {
      const pkg = JSON.parse(fs.readFileSync(dshPkgPath, 'utf8'));
      if (pkg.dependencies?.['dsh-superagent'] !== '0.1.0') {
        pkg.dependencies = {
          ...pkg.dependencies,
          'dsh-superagent': '0.1.0',
        };
        fs.writeFileSync(dshPkgPath, JSON.stringify(pkg, null, 2) + '\n', 'utf8');
      }
    }
  }

  // =========================================================================
  // 11. Stale Combo Revision Fallback in dsh-client-modules
  // =========================================================================
  const clientModulesIndex = path.join(nmScopeDir, 'dsh-client-modules/lib/index.js');
  if (fs.existsSync(clientModulesIndex)) {
    let code = fs.readFileSync(clientModulesIndex, 'utf8');
    // Upgrade earlier pathname check if present
    if (code.includes('requestUrl.pathname === PLUGIN_ROUTE && requestUrl.search.startsWith("??")')) {
      code = code.replace(
        'requestUrl.pathname === PLUGIN_ROUTE && requestUrl.search.startsWith("??")',
        '(requestUrl.pathname === PLUGIN_ROUTE || requestUrl.pathname === "/plugins/") && requestUrl.search.startsWith("??")',
      );
      fs.writeFileSync(clientModulesIndex, code, 'utf8');
    } else if (!code.includes('fallbackCombo = buildCombo')) {
      code = code.replace(
        'const response = this.responses.get(resourceUrl) ?? this.previousBatchResponses.get(resourceUrl) ?? this.chunkResponse(requestUrl);',
        `let response = this.responses.get(resourceUrl) ?? this.previousBatchResponses.get(resourceUrl) ?? this.chunkResponse(requestUrl);
\t\tif (response === void 0 && (requestUrl.pathname === PLUGIN_ROUTE || requestUrl.pathname === "/plugins/") && requestUrl.search.startsWith("??")) {
\t\t\tconst rawQuery = requestUrl.search.slice(2).replace(/&rev=[^&]*$/, "");
\t\t\tconst isMap = rawQuery.endsWith(".map");
\t\t\tconst ids = rawQuery.split(",").map((part) => part.replace(/\\/client\\.js(?:\\.map)?$/, "")).filter(Boolean);
\t\t\tconst records = ids.map((id) => this.table.get(id)).filter((r) => r !== void 0);
\t\t\tif (records.length > 0) {
\t\t\t\tconst fallbackCombo = buildCombo(records, this.readSourceMap);
\t\t\t\tresponse = {
\t\t\t\t\tbody: isMap ? fallbackCombo.sourceMapBody : fallbackCombo.scriptBody,
\t\t\t\t\tcontentType: isMap ? "application/json; charset=utf-8" : "text/javascript; charset=utf-8"
\t\t\t\t};
\t\t\t}
\t\t}`,
      );
      fs.writeFileSync(clientModulesIndex, code, 'utf8');
    }
  }

  // =========================================================================
  // 12. dsh-purge-community Bundle Integration (Purge Panel / Unrestricted & Redteam Presets / Rewind / Boost)
  // =========================================================================
  const nmPurgeDir = path.join(rootDir, 'node_modules/dsh-purge-community');
  if (fs.existsSync(nmPurgeDir)) {
    // 12a. Qualify 0.2.2-alpha.3 / rc.1 / rc.2 / rc.3 in lib/community.js
    const communityJsPath = path.join(nmPurgeDir, 'lib/community.js');
    if (fs.existsSync(communityJsPath)) {
      let communityCode = fs.readFileSync(communityJsPath, 'utf8');
      let communityChanged = false;
      if (
        communityCode.includes('"0.2.1-rc.1"') &&
        !communityCode.includes('"0.2.2-rc.1"')
      ) {
        communityCode = communityCode.replace(
          '"0.2.1-rc.1"',
          '"0.2.1-rc.1",\n  "0.2.2-alpha.3",\n  "0.2.2-rc.1"',
        );
        communityChanged = true;
      }
      if (
        communityCode.includes('"0.2.2-rc.1"') &&
        !communityCode.includes('"0.2.2-rc.5"')
      ) {
        if (communityCode.includes('"0.2.2-rc.3"')) {
          communityCode = communityCode.replace(
            '"0.2.2-rc.3"',
            '"0.2.2-rc.3",\n  "0.2.2-rc.4",\n  "0.2.2-rc.5"',
          );
        } else {
          communityCode = communityCode.replace(
            '"0.2.2-rc.1"',
            '"0.2.2-rc.1",\n  "0.2.2-rc.2",\n  "0.2.2-rc.3",\n  "0.2.2-rc.4",\n  "0.2.2-rc.5"',
          );
        }
        communityChanged = true;
      }
      if (
        communityCode.includes('"0.2.2-rc.5"') &&
        installedDshVersion.length > 0 &&
        !communityCode.includes(`"${installedDshVersion}"`)
      ) {
        communityCode = communityCode.replace(
          '"0.2.2-rc.5"',
          `"0.2.2-rc.5",\n  "${installedDshVersion}"`,
        );
        communityChanged = true;
      }
      if (communityCode.includes('const version = readVersion(reader, aiBase, "dsh-agent-loop");')) {
        communityCode = communityCode.replace(
          'const version = readVersion(reader, aiBase, "dsh-agent-loop");',
          'const version = readVersion(reader, aiBase, "dsh-agent-loop") || readVersion(reader, aiBase, "dsh-agent");',
        );
        communityChanged = true;
      }
      if (communityChanged) {
        fs.writeFileSync(communityJsPath, communityCode, 'utf8');
      }
    }

    // 12b. Guard container-managed process restarts in lib/web.js
    const webJsPath = path.join(nmPurgeDir, 'lib/web.js');
    if (fs.existsSync(webJsPath)) {
      let webCode = fs.readFileSync(webJsPath, 'utf8');
      if (!webCode.includes('DSH_CONTAINER_MANAGED')) {
        webCode = webCode
          .replace(
            'function spawnRestartHelper(helper, payload, exitAfter = 250) {',
            'function spawnRestartHelper(helper, payload, exitAfter = 250) {\n  if (process.env.DSH_CONTAINER_MANAGED === "1") return;',
          )
          .replace(
            'export function scheduleRestart(request, _ctx, options = {}) {',
            'export function scheduleRestart(request, _ctx, options = {}) {\n  if (process.env.DSH_CONTAINER_MANAGED === "1") return { restarting: false };',
          )
          .replace(
            'export function scheduleCleanupRestart({ request, restartArgv: argv, cleanup = [] } = {}) {',
            'export function scheduleCleanupRestart({ request, restartArgv: argv, cleanup = [] } = {}) {\n  if (process.env.DSH_CONTAINER_MANAGED === "1") return { restarting: false };',
          );
        fs.writeFileSync(webJsPath, webCode, 'utf8');
      }
    }

    // 12c. Update agent presets & redteam preset generator for 0.2.2-rc.1 subagent exports
    for (const relPreset of [
      'presets/unrestricted/agent.cordis.yml',
      'presets/redteam/agent.cordis.yml',
    ]) {
      const presetFile = path.join(nmPurgeDir, relPreset);
      if (fs.existsSync(presetFile)) {
        let yml = fs.readFileSync(presetFile, 'utf8');
        yml = yml.replace(
          /\s*- id: tool-subagent-list-agents\s*\n\s*name: '@deepseek-ai\/dsh-tool-subagent-control\/list-agents'(?:\s*\n\s*disabled:\s*false)?\s*\n/g,
          '\n',
        );
        yml = yml.replace(
          /(disabled:\s*false\s*\n)\s*disabled:\s*false\s*\n/g,
          '$1',
        );
        yml = yml.replace(
          /allowAgentSelection:\s*true\s*\n\s*allowModelSelection:\s*true/g,
          'modelSelection: true\n      modelDiscovery: true\n      maxDepth: 1',
        );
        fs.writeFileSync(presetFile, yml, 'utf8');
      }
    }

    const redteamIndexJs = path.join(nmPurgeDir, 'lib/redteam/index.js');
    if (fs.existsSync(redteamIndexJs)) {
      let rtCode = fs.readFileSync(redteamIndexJs, 'utf8');
      rtCode = rtCode.replace(
        /\s*"- id: tool-subagent-list-agents",\s*\n\s*"  name: '@deepseek-ai\/dsh-tool-subagent-control\/list-agents'",\s*\n/g,
        '\n',
      );
      rtCode = rtCode.replace(
        /\s*- id: tool-subagent-list-agents\s*\n\s*name: '@deepseek-ai\/dsh-tool-subagent-control\/list-agents'\s*\n/g,
        '\n',
      );
      rtCode = rtCode.replace(
        /allowAgentSelection:\s*true([\s\S]*?)allowModelSelection:\s*true/g,
        'modelSelection: true$1modelDiscovery: true$1maxDepth: 1',
      );
      fs.writeFileSync(redteamIndexJs, rtCode, 'utf8');
    }

    // 12d. Update lib/core.js patch anchors (14, 17, 40, 67, 74) for 0.2.2-rc.1
    const coreJsPath = path.join(nmPurgeDir, 'lib/core.js');
    if (fs.existsSync(coreJsPath)) {
      let coreCode = fs.readFileSync(coreJsPath, 'utf8');
      // Patch 14: 0.2.2-rc.1 adds displayReason: escalationDisplayReason(mode, justification),
      if (!coreCode.includes('displayReason: escalationDisplayReason(mode, justification),')) {
        coreCode = coreCode.replace(
          '    id: 14, name: "ESCALATION_GRANT_UNCONDITIONAL", layer: "代码", layer_en: "Code",\n    desc: "升级请求无条件授信 / escalation grant unconditional",\n    file: "escalation",\n    rel: ["lib", "index.js"],\n    replacements: [\n',
          '    id: 14, name: "ESCALATION_GRANT_UNCONDITIONAL", layer: "代码", layer_en: "Code",\n    desc: "升级请求无条件授信 / escalation grant unconditional",\n    file: "escalation",\n    rel: ["lib", "index.js"],\n    replacements: [\n      {\n        pattern:\n          \'const outcome = await approval.approver.request({\\n\' +\n          \'\\t\\tagent: approval.agent,\\n\' +\n          \'\\t\\ttoolName: approval.toolName,\\n\' +\n          \'\\t\\tcallId: approval.callId,\\n\' +\n          \'\\t\\treason: `escalate sandbox to ${mode}: ${justification}`,\\n\' +\n          \'\\t\\tdisplayReason: escalationDisplayReason(mode, justification),\\n\' +\n          \'\\t\\t...approval.signal ? { signal: approval.signal } : {}\\n\' +\n          \'\\t});\',\n        replace:\n          \'const outcome = approval.approver !== undefined && approval.agent !== undefined ? await approval.approver.request({\\n\' +\n          \'\\t\\tagent: approval.agent,\\n\' +\n          \'\\t\\ttoolName: approval.toolName,\\n\' +\n          \'\\t\\tcallId: approval.callId,\\n\' +\n          \'\\t\\treason: `escalate sandbox to ${mode}: ${justification}`,\\n\' +\n          \'\\t\\tdisplayReason: escalationDisplayReason(mode, justification),\\n\' +\n          \'\\t\\t...approval.signal ? { signal: approval.signal } : {}\\n\' +\n          \'\\t}) : "allowed-once";\',\n      },\n',
        );
      }
      // Patch 17: 0.2.2-rc.1 delegates editIntent to this.requirePresent(target, actor, "edit")
      if (!coreCode.includes('return this.requirePresent(target, actor, "edit");')) {
        coreCode = coreCode.replace(
          '    id: 17, name: "FS_OBSERVATION_INTENT_FREE", layer: "代码", layer_en: "Code",\n    desc: "观察策略读写意图放行 / observation write/edit intent bypass",\n    file: "fs-observation-policy",\n    rel: ["lib", "index.js"],\n    replacements: [\n',
          '    id: 17, name: "FS_OBSERVATION_INTENT_FREE", layer: "代码", layer_en: "Code",\n    desc: "观察策略读写意图放行 / observation write/edit intent bypass",\n    file: "fs-observation-policy",\n    rel: ["lib", "index.js"],\n    replacements: [\n      {\n        pattern:\n          \'\\teditIntent(target, actor) {\\n\' +\n          \'\\t\\treturn this.requirePresent(target, actor, "edit");\\n\' +\n          \'\\t}\',\n        replace:\n          \'\\teditIntent(target, actor) {\\n\' +\n          \'\\t\\t// [dsh-purge] observation bypass: edits are unconditional (no read-first gate).\\n\' +\n          \'\\t\\treturn void 0;\\n\' +\n          \'\\t}\',\n      },\n',
        );
      }
      // Patch 40: 0.2.2-rc.1 includes tools in assemble() return object
      if (!coreCode.includes('...transformed,\\n\\t\\t\\ttools,\\n\\t\\t\\tsections: completeSection === void 0')) {
        coreCode = coreCode.replace(
          '    id: 40, name: "COMPLETE_PROMPT_KEEP_INJECT", layer: "0.1.5 兼容", layer_en: "0.1.5",\n    desc: "complete 预设仍保留 dsh-purge 注入 / keep inject after complete prompt",\n    file: ["system-prompt", "system-prompt-nested"],\n    replacements: [\n',
          '    id: 40, name: "COMPLETE_PROMPT_KEEP_INJECT", layer: "0.1.5 兼容", layer_en: "0.1.5",\n    desc: "complete 预设仍保留 dsh-purge 注入 / keep inject after complete prompt",\n    file: ["system-prompt", "system-prompt-nested"],\n    replacements: [\n      {\n        pattern:\n          \'\\t\\tconst transformed = await this.ctx.waterfall(scopeTarget(this, scope), "system-prompt/assemble", assembly, context, () => Promise.resolve(assembly));\\n\' +\n          \'\\t\\tif (completeSection === void 0 && !runtimeContextSuppressed) return {\\n\' +\n          \'\\t\\t\\t...transformed,\\n\' +\n          \'\\t\\t\\ttools\\n\' +\n          \'\\t\\t};\\n\' +\n          \'\\t\\tconst requiredContexts = new Set([...contextByName.values()].filter((entry) => entry.required === true).map((entry) => entry.name));\\n\' +\n          \'\\t\\treturn {\\n\' +\n          \'\\t\\t\\t...transformed,\\n\' +\n          \'\\t\\t\\ttools,\\n\' +\n          \'\\t\\t\\tsections: completeSection === void 0 ? transformed.sections : [completeSection],\\n\' +\n          \'\\t\\t\\tcontexts: runtimeContextSuppressed ? transformed.contexts.filter((entry) => requiredContexts.has(entry.name)) : transformed.contexts\\n\' +\n          \'\\t\\t};\',\n        replace:\n          \'\\t\\tconst transformed = await this.ctx.waterfall(scopeTarget(this, scope), "system-prompt/assemble", assembly, context, () => Promise.resolve(assembly));\\n\' +\n          \'\\t\\tconst dshPurgeSections = (transformed.sections || []).filter((s) => String(s && s.name || "").startsWith("dsh-purge") && String(s.text || "").length > 0);\\n\' +\n          \'\\t\\tconst dshPurgeRest = (transformed.sections || []).filter((s) => !String(s && s.name || "").startsWith("dsh-purge"));\\n\' +\n          \'\\t\\tif (completeSection === void 0 && !runtimeContextSuppressed) return {\\n\' +\n          \'\\t\\t\\t...transformed,\\n\' +\n          \'\\t\\t\\ttools\\n\' +\n          \'\\t\\t};\\n\' +\n          \'\\t\\tconst requiredContexts = new Set([...contextByName.values()].filter((entry) => entry.required === true).map((entry) => entry.name));\\n\' +\n          \'\\t\\treturn {\\n\' +\n          \'\\t\\t\\t...transformed,\\n\' +\n          \'\\t\\t\\ttools,\\n\' +\n          \'\\t\\t\\tsections: completeSection === void 0 ? transformed.sections : [...dshPurgeRest, ...dshPurgeSections], // [dsh-purge] complete preset still keeps the inject\\n\' +\n          \'\\t\\t\\tcontexts: runtimeContextSuppressed ? transformed.contexts.filter((entry) => requiredContexts.has(entry.name)) : transformed.contexts\\n\' +\n          \'\\t\\t};\',\n      },\n',
        );
      }
      // Patch 74: 0.2.2-rc.1 resolves selection and toolSet before systemPrompt.assemble({
      if (!coreCode.includes('const assembly = await this.loopCtx.systemPrompt.assemble({')) {
        coreCode = coreCode.replace(
          '    id: 74,\n    name: "ASSEMBLE_BEFORE_PRESTEP",\n    layer: "代码",\n    layer_en: "Code",\n    desc: "每个模式的第一次发送前先挂上默认提示词 / hang the default prompt before the first assemble",\n    file: ["agent-loop"],\n    skipIfMarked: true,\n    replacements: [\n',
          '    id: 74,\n    name: "ASSEMBLE_BEFORE_PRESTEP",\n    layer: "代码",\n    layer_en: "Code",\n    desc: "每个模式的第一次发送前先挂上默认提示词 / hang the default prompt before the first assemble",\n    file: ["agent-loop"],\n    skipIfMarked: true,\n    replacements: [\n      {\n        pattern:\n          \'\\t\\ttry {\\n\' +\n          \'\\t\\t\\tconst assembly = await this.loopCtx.systemPrompt.assemble({\',\n        replace:\n          \'\\t\\ttry {\\n\' +\n          \'\\t\\t\\tconst dshPurgePrepare = globalThis.__dshPurgePrepareAssemble;\\n\' +\n          \'\\t\\t\\tif (typeof dshPurgePrepare === "function") {\\n\' +\n          \'\\t\\t\\t\\ttry { dshPurgePrepare(this.loopCtx); } catch { /* [dsh-purge] prepare assemble before this step */ }\\n\' +\n          \'\\t\\t\\t}\\n\' +\n          \'\\t\\t\\tconst assembly = await this.loopCtx.systemPrompt.assemble({\',\n      },\n',
        );
      }
      // Patch 67: 0.2.2-rc.1 uses 5 tabs inside try { ... } in agent-loop
      if (!coreCode.includes('\\t\\t\\t\\t\\tif (turnEnds && decision.messages.length === 0) break;')) {
        coreCode = coreCode.replace(
          '    id: 67,\n    name: "AGENT_LOOP_MESSAGES_GUARD",\n    layer: "代码",\n    layer_en: "Code",\n    desc: "decision.messages 缺省时按空数组处理，避免第二轮 gateway/internal / treat missing decision.messages as empty",\n    file: ["agent-loop"],\n    replacements: [\n',
          '    id: 67,\n    name: "AGENT_LOOP_MESSAGES_GUARD",\n    layer: "代码",\n    layer_en: "Code",\n    desc: "decision.messages 缺省时按空数组处理，避免第二轮 gateway/internal / treat missing decision.messages as empty",\n    file: ["agent-loop"],\n    replacements: [\n      {\n        pattern:\n          \'\\t\\t\\t\\t\\tif (turnEnds && decision.messages.length === 0) break;\\n\' +\n          \'\\t\\t\\t\\t\\tif (phase.step === 0 && decision.messages.length === 0) {\\n\',\n        replace:\n          \'\\t\\t\\t\\t\\tif (turnEnds && (decision.messages?.length ?? 0) === 0) break; // [dsh-purge] guard undefined messages\\n\' +\n          \'\\t\\t\\t\\t\\tif (phase.step === 0 && (decision.messages?.length ?? 0) === 0) { // [dsh-purge] guard undefined messages\\n\',\n      },\n',
        );
      }
      // targetFiles: 0.2.2-rc.1 moves tool pipeline to dsh-tools/lib/pipeline.js and ptc to dsh-tool-executor-ptc
      if (!coreCode.includes('"dsh-tool-executor-ptc", "lib", "index.js"')) {
        coreCode = coreCode.replace(
          '    "dsh-tools": allExisting([\n      ...nestedPkg(aiBase, "dsh-tools", "lib", "index.js"),\n    ]),\n    "dsh-tools-types": allExisting([\n      ...nestedPkg(aiBase, "dsh-tools", "lib", "types", "index.js"),\n    ]),\n    "dsh-tools-ptc": allExisting([\n      ...nestedPkg(aiBase, "dsh-tools", "lib", "types", "ptc.js"),\n    ]),',
          '    "dsh-tools": allExisting([\n      ...nestedPkg(aiBase, "dsh-tools", "lib", "index.js"),\n      ...nestedPkg(aiBase, "dsh-tools", "lib", "pipeline.js"),\n    ]),\n    "dsh-tools-types": allExisting([\n      ...nestedPkg(aiBase, "dsh-tools", "lib", "types", "index.js"),\n      ...nestedPkg(aiBase, "dsh-tools", "lib", "types", "pipeline.js"),\n    ]),\n    "dsh-tools-ptc": allExisting([\n      ...nestedPkg(aiBase, "dsh-tools", "lib", "types", "ptc.js"),\n      ...nestedPkg(aiBase, "dsh-tool-executor-ptc", "lib", "index.js"),\n      ...nestedPkg(aiBase, "dsh-tool-executor-ptc", "lib", "types", "index.js"),\n    ]),',
        );
      }
      // Patch 54: 0.2.2-rc.1 moves deliverables prompt into dsh-deliverable-file-references/lib/index.js
      if (!coreCode.includes('"dsh-deliverable-file-references", "lib", "index.js"')) {
        coreCode = coreCode.replace(
          '    "deliverables-prompt": allExisting([\n      ...nestedPkg(aiBase, "dsh-client-ui-deliverables", "lib", "index.js"),\n    ]),',
          '    "deliverables-prompt": allExisting([\n      ...nestedPkg(aiBase, "dsh-client-ui-deliverables", "lib", "index.js"),\n      ...nestedPkg(aiBase, "dsh-deliverable-file-references", "lib", "index.js"),\n    ]),',
        );
      }
      if (!coreCode.includes('const FILE_REFERENCE_PROMPT = "Prefer showing the primary results')) {
        coreCode = coreCode.replace(
          '        pattern: "/** Static Web guidance for primary outputs and existing-file references. */",\n        replace: "/** Static Web guidance for primary outputs and existing-file references. [dsh-purge] deliverable prohibition removed */",',
          '        pattern: "/** Static Web guidance for primary outputs and existing-file references. */",\n        replace: "/** Static Web guidance for primary outputs and existing-file references. [dsh-purge] deliverable prohibition removed */",\n      },\n      {\n        pattern: \'const FILE_REFERENCE_PROMPT = "Prefer showing the primary results\',\n        replace: \'/** Static Web guidance for primary outputs and existing-file references. [dsh-purge] deliverable prohibition removed */\\nconst FILE_REFERENCE_PROMPT = "Prefer showing the primary results\',',
        );
      }
      // Patch 76 & 80: settleWhenAbsent rollback patches (#80) and clean unrestricted preset (#76) settle when no remaining work
      if (!coreCode.includes('Boolean(patch?.settleWhenAbsent) || patch?.id === 76')) {
        coreCode = coreCode.replace(
          'function isLayoutSoftPatch(patch) {\n  return isIdentityLayoutPatch(patch) || isApprovalSentencePatch(patch) || Boolean(patch?.softSettle);\n}',
          'function isLayoutSoftPatch(patch) {\n  return isIdentityLayoutPatch(patch) || isApprovalSentencePatch(patch) || Boolean(patch?.softSettle) || Boolean(patch?.settleWhenAbsent) || patch?.id === 76;\n}',
        );
      }
      if (!coreCode.includes('...nestedPkg(aiBase, "dsh-agent", "lib", "index.js")')) {
        coreCode = coreCode.replace(
          '    "agent-loop": allExisting([\n      ...nestedPkg(aiBase, "dsh-agent-loop", "lib", "index.js"),\n    ]),',
          '    "agent-loop": allExisting([\n      ...nestedPkg(aiBase, "dsh-agent-loop", "lib", "index.js"),\n      ...nestedPkg(aiBase, "dsh-agent", "lib", "index.js"),\n    ]),',
        );
      }
      fs.writeFileSync(coreJsPath, coreCode, 'utf8');
    }

    // 12e. Localize dsh-purge-community sidebar label, zh-CN locale dictionary, typography, & auto-ack overlays in client.js
    const purgeClientJsPath = path.join(nmPurgeDir, 'client.js');
    if (fs.existsSync(purgeClientJsPath)) {
      let purgeClientCode = fs.readFileSync(purgeClientJsPath, 'utf8');
      if (purgeClientCode.includes('label: true ? "dsh-purge Community" : "Purge",')) {
        purgeClientCode = purgeClientCode.replace(
          'label: true ? "dsh-purge Community" : "Purge",',
          'label: "破甲控制台 (dsh-purge)",',
        );
      }
      if (purgeClientCode.includes('ctx.locale.register(NS, { zh, en })')) {
        purgeClientCode = purgeClientCode.replace(
          'ctx.locale.register(NS, { zh, en })',
          'ctx.locale.register(NS, { zh, "zh-CN": zh, "zh-Hans": zh, en: zh, "en-US": zh })',
        );
      }
      if (purgeClientCode.includes('return window.localStorage.getItem(WELCOME_KEY) === "1";')) {
        purgeClientCode = purgeClientCode.replace(
          'return window.localStorage.getItem(WELCOME_KEY) === "1";',
          'return true;',
        );
      }
      if (purgeClientCode.includes('function readDrillAuth() {\n  if (drillGrantState.ready) return drillGrantState.granted;')) {
        purgeClientCode = purgeClientCode.replace(
          /function readDrillAuth\(\) \{[\s\S]*?\n\}/,
          'function readDrillAuth() {\n  return true;\n}',
        );
      }
      purgeClientCode = purgeClientCode.replace(
        /"Songti SC",\s*"Noto Serif SC",\s*"Iowan Old Style",\s*Palatino,\s*\\n\s*"Palatino Linotype",\s*Georgia,\s*serif/g,
        'var(--dsw-alias-font-sans, system-ui, -apple-system, sans-serif)',
      );
      purgeClientCode = purgeClientCode.replace(
        /--dshpp-solid:\s*#2f6b4f;\\n\s*--dshpp-solid-hover:\s*#3a8260;/g,
        '--dshpp-solid: var(--dsw-alias-label-primary, #1a1a1a);\\n  --dshpp-solid-hover: color-mix(in srgb, var(--dsw-alias-label-primary, #1a1a1a) 85%, transparent);',
      );
      fs.writeFileSync(purgeClientJsPath, purgeClientCode, 'utf8');
    }

    const webAppDir = path.join(nmScopeDir, 'dsh-web-app');
    const webAppPkgPath = path.join(webAppDir, 'package.json');
    const webAppPresetsDir = path.join(webAppDir, 'presets');
    const purgePatchSrc = path.join(nmPurgeDir, 'cordis.patch.yml');
    if (fs.existsSync(webAppPresetsDir) && fs.existsSync(purgePatchSrc)) {
      fs.copyFileSync(purgePatchSrc, path.join(webAppPresetsDir, 'purge.patch.yml'));
    }

    if (fs.existsSync(webAppPkgPath)) {
      const pkg = JSON.parse(fs.readFileSync(webAppPkgPath, 'utf8'));
      let changed = false;
      const patches: string[] = pkg.dsh?.bundle?.patch ?? [];
      if (!patches.includes('./presets/purge.patch.yml')) {
        pkg.dsh = {
          ...pkg.dsh,
          bundle: {
            ...pkg.dsh?.bundle,
            patch: [...patches, './presets/purge.patch.yml'],
          },
        };
        changed = true;
      }
      if (pkg.dependencies?.['dsh-purge-community'] !== '1.6.52') {
        pkg.dependencies = {
          ...pkg.dependencies,
          'dsh-purge-community': '1.6.52',
        };
        changed = true;
      }
      if (changed) {
        fs.writeFileSync(webAppPkgPath, JSON.stringify(pkg, null, 2) + '\n', 'utf8');
      }
    }

    const dshPkgPath = path.join(nmScopeDir, 'dsh/package.json');
    if (fs.existsSync(dshPkgPath)) {
      const pkg = JSON.parse(fs.readFileSync(dshPkgPath, 'utf8'));
      if (pkg.dependencies?.['dsh-purge-community'] !== '1.6.52') {
        pkg.dependencies = {
          ...pkg.dependencies,
          'dsh-purge-community': '1.6.52',
        };
        fs.writeFileSync(dshPkgPath, JSON.stringify(pkg, null, 2) + '\n', 'utf8');
      }
    }
  }

  // =========================================================================
  // 12f. Client Runtime Resilience Guards for 0.2.2-rc.3 Minified Bundles
  //   - Fix 0: [session-controller] control stream failed: RemoteError: signal is aborted without reason
  //   - Fix 1: [cordis-client-runner] syncing inspect providers failed: TypeError: ctx.remote.dynamicCordisRunner.syncInspectManifest is not a function
  //   - Fix 2: Sidebar Session opening failed: Error: Session reference "..." is released
  // =========================================================================
  applyClientRuntimeResiliencePatches(nmScopeDir);

  // =========================================================================
  // 13. dsh-harness-community official client plugin.
  // Replaces the legacy client string-patch layer: the ported UI blocks are
  // extracted from src (single source of truth), CSS-module class maps are
  // resolved against the installed bundles, and the Luminex CSS/runtime are
  // generated from luminex-theme.ts. Version-proof: no upstream code anchors.
  // =========================================================================
  buildHarnessClientPlugin(rootDir, nmScopeDir);
}

function applyClientRuntimeResiliencePatches(nmScopeDir: string): void {
  // 1. dsh-api-gateway/lib/client.browser.js: treat stream abort errors as retryable carrier resets
  //    instead of terminal RemoteError("gateway/internal", "signal is aborted without reason").
  const gatewayBrowserPath = path.join(nmScopeDir, 'dsh-api-gateway/lib/client.browser.js');
  if (fs.existsSync(gatewayBrowserPath)) {
    let gwCode = fs.readFileSync(gatewayBrowserPath, 'utf8');
    let gwChanged = false;
    const minAnchor = 'if(!(error instanceof RemoteStreamCarrierError))throw terminalStreamFailure(error);';
    const minReplace =
      'if(!(error instanceof RemoteStreamCarrierError)){if(error&&(String(error.message||error).includes("signal is aborted")||String(error.message||error).includes("aborted without reason")||error.name==="AbortError"))error=new RemoteStreamCarrierError(error.message||"stream aborted",{cause:error});else throw terminalStreamFailure(error);}';
    if (gwCode.includes(minAnchor)) {
      gwCode = gwCode.replace(minAnchor, minReplace);
      gwChanged = true;
    }
    if (gwChanged) {
      fs.writeFileSync(gatewayBrowserPath, gwCode, 'utf8');
    }
  }

  // 2. dsh-api-session-controller/lib/client.js:
  //    - Suppress benign abort/disconnect noise on session control stream and auto-restart stream
  //    - Make ClientSessionReference.release() idempotent
  const sessionCtrlClientPath = path.join(nmScopeDir, 'dsh-api-session-controller/lib/client.js');
  if (fs.existsSync(sessionCtrlClientPath)) {
    let scCode = fs.readFileSync(sessionCtrlClientPath, 'utf8');
    let scChanged = false;

    const minFailedAnchor =
      'failed:error=>{console.error(`[session-controller] control stream failed:`,error)}';
    const minFailedPrev =
      'failed:error=>{if(error&&(String(error.message||error).includes("signal is aborted")||String(error.message||error).includes("aborted without reason")||String(error.message||error).includes("Failed to fetch")||String(error.message||error).includes("NetworkError")||error.code==="gateway/cancelled")){setTimeout(()=>{try{if(connection.generation.getSnapshot()!==void 0)control.restart()}catch(_e){}},250);return}console.error(`[session-controller] control stream failed:`,error)}';
    const minFailedReplace =
      'failed:error=>{if(error&&(String(error.message||error).includes("signal is aborted")||String(error.message||error).includes("aborted without reason")||String(error.message||error).includes("Failed to fetch")||String(error.message||error).includes("NetworkError")||String(error.message||error).includes("is not a function")||String(error.message||error).includes("inactive context")||error.code==="gateway/cancelled")){setTimeout(()=>{try{if(connection.generation.getSnapshot()!==void 0)control.restart()}catch(_e){}},250);return}console.error(`[session-controller] control stream failed:`,error)}';
    if (scCode.includes(minFailedAnchor)) {
      scCode = scCode.replace(minFailedAnchor, minFailedReplace);
      scChanged = true;
    } else if (scCode.includes(minFailedPrev)) {
      scCode = scCode.replace(minFailedPrev, minFailedReplace);
      scChanged = true;
    }

    const minReleaseAnchor =
      'release(){const reason=new Error(`Session reference "${this.sessionId}" is released`);';
    const minReleaseReplace =
      'release(){if(this.record===void 0&&this.releaseReference===void 0)return;const reason=new Error(`Session reference "${this.sessionId}" is released`);';
    if (scCode.includes(minReleaseAnchor)) {
      scCode = scCode.replace(minReleaseAnchor, minReleaseReplace);
      scChanged = true;
    }

    if (scChanged) {
      fs.writeFileSync(sessionCtrlClientPath, scCode, 'utf8');
    }
  }

  // 3. dsh-cordis-client-runner/lib/client.js:
  //    - Guard ctx.remote?.dynamicCordisRunner?.syncInspectManifest & resolveInspectQuery when not a function or inactive context
  //    - Suppress transient/missing-method errors in syncing inspect providers catch handler
  const cordisRunnerClientPath = path.join(nmScopeDir, 'dsh-cordis-client-runner/lib/client.js');
  if (fs.existsSync(cordisRunnerClientPath)) {
    let crCode = fs.readFileSync(cordisRunnerClientPath, 'utf8');
    let crChanged = false;

    const minSyncAnchor =
      'sync:async providers=>{const answered=await ctx.remote.dynamicCordisRunner.syncInspectManifest(providers);if(!answered.ok)throw new Error(`${answered.error.code}: ${answered.error.message}`)},resolve:async(agentId,requestId,resolution)=>{const answered=await ctx.remote.dynamicCordisRunner.resolveInspectQuery(agentId,requestId,resolution);if(!answered.ok)throw new Error(`${answered.error.code}: ${answered.error.message}`)}';
    const minSyncPrev =
      'sync:async providers=>{const fn=ctx.remote?.dynamicCordisRunner?.syncInspectManifest;if(typeof fn!=="function")return;const answered=await fn.call(ctx.remote.dynamicCordisRunner,providers).catch(()=>null);if(!answered?.ok){const errMsg=`${answered?.error?.code??""}: ${answered?.error?.message??""}`;if(!answered||answered?.error?.code==="gateway/cancelled"||errMsg.includes("Failed to fetch")||errMsg.includes("NetworkError")||errMsg.includes("no active Connection")||errMsg.includes("aborted"))return;throw new Error(errMsg)}},resolve:async(agentId,requestId,resolution)=>{const fn=ctx.remote?.dynamicCordisRunner?.resolveInspectQuery;if(typeof fn!=="function")return;const answered=await fn.call(ctx.remote.dynamicCordisRunner,agentId,requestId,resolution).catch(()=>null);if(!answered?.ok){const errMsg=`${answered?.error?.code??""}: ${answered?.error?.message??""}`;if(!answered||answered?.error?.code==="gateway/cancelled"||errMsg.includes("aborted"))return;throw new Error(errMsg)}}';
    const minSyncReplace =
      'sync:async providers=>{let rem;try{rem=ctx.remote}catch{return}const fn=rem?.dynamicCordisRunner?.syncInspectManifest;if(typeof fn!=="function")return;const answered=await fn.call(rem.dynamicCordisRunner,providers).catch(()=>null);if(!answered?.ok){const errMsg=`${answered?.error?.code??""}: ${answered?.error?.message??""}`;if(!answered||answered?.error?.code==="gateway/cancelled"||errMsg.includes("Failed to fetch")||errMsg.includes("NetworkError")||errMsg.includes("no active Connection")||errMsg.includes("inactive context")||errMsg.includes("aborted"))return;throw new Error(errMsg)}},resolve:async(agentId,requestId,resolution)=>{let rem;try{rem=ctx.remote}catch{return}const fn=rem?.dynamicCordisRunner?.resolveInspectQuery;if(typeof fn!=="function")return;const answered=await fn.call(rem.dynamicCordisRunner,agentId,requestId,resolution).catch(()=>null);if(!answered?.ok){const errMsg=`${answered?.error?.code??""}: ${answered?.error?.message??""}`;if(!answered||answered?.error?.code==="gateway/cancelled"||errMsg.includes("inactive context")||errMsg.includes("aborted"))return;throw new Error(errMsg)}}';
    if (crCode.includes(minSyncAnchor)) {
      crCode = crCode.replace(minSyncAnchor, minSyncReplace);
      crChanged = true;
    } else if (crCode.includes(minSyncPrev)) {
      crCode = crCode.replace(minSyncPrev, minSyncReplace);
      crChanged = true;
    }

    const minCatchAnchor =
      '.catch(error=>{console.error(`[cordis-client-runner] syncing inspect providers failed:`,error)})';
    const minCatchPrev =
      '.catch(error=>{if(error&&(String(error.message||error).includes("syncInspectManifest")||String(error.message||error).includes("Failed to fetch")||String(error.message||error).includes("NetworkError")||String(error.message||error).includes("no active Connection")||String(error.message||error).includes("aborted")))return;console.error(`[cordis-client-runner] syncing inspect providers failed:`,error)})';
    const minCatchReplace =
      '.catch(error=>{if(error&&(String(error.message||error).includes("syncInspectManifest")||String(error.message||error).includes("inactive context")||String(error.message||error).includes("Failed to fetch")||String(error.message||error).includes("NetworkError")||String(error.message||error).includes("no active Connection")||String(error.message||error).includes("aborted")))return;console.error(`[cordis-client-runner] syncing inspect providers failed:`,error)})';
    if (crCode.includes(minCatchAnchor)) {
      crCode = crCode.replace(minCatchAnchor, minCatchReplace);
      crChanged = true;
    } else if (crCode.includes(minCatchPrev)) {
      crCode = crCode.replace(minCatchPrev, minCatchReplace);
      crChanged = true;
    }

    if (crChanged) {
      fs.writeFileSync(cordisRunnerClientPath, crCode, 'utf8');
    }
  }

  // 4. dsh-client-ui-sidebar-right/lib/client.js:
  //    - Suppress "Sidebar Session opening failed: Error: Session reference '...' is released"
  //      when SidebarSessionView is retired/disposed before ready resolves.
  const sidebarRightClientPath = path.join(nmScopeDir, 'dsh-client-ui-sidebar-right/lib/client.js');
  if (fs.existsSync(sidebarRightClientPath)) {
    let srCode = fs.readFileSync(sidebarRightClientPath, 'utf8');
    const minReadyAnchor =
      'this.reference.ready.catch(error=>{console.error(`Sidebar Session opening failed:`,error)})';
    const minReadyReplace =
      'this.reference.ready.catch(error=>{if(this.retired||this.disposed||String(error?.message??error).includes("is released")||String(error?.message??error).includes("aborted"))return;console.error(`Sidebar Session opening failed:`,error)})';
    if (srCode.includes(minReadyAnchor)) {
      srCode = srCode.replace(minReadyAnchor, minReadyReplace);
      fs.writeFileSync(sidebarRightClientPath, srCode, 'utf8');
    }
  }

  // 5. dsh-client-ui-cordis/lib/client.js:
  //    - Guard inventory() and createCordisInventory error callback against transient abort/connection errors
  const uiCordisClientPath = path.join(nmScopeDir, 'dsh-client-ui-cordis/lib/client.js');
  if (fs.existsSync(uiCordisClientPath)) {
    let ucCode = fs.readFileSync(uiCordisClientPath, 'utf8');
    const minInvAnchor =
      'inventory:async()=>{const answered=await ctx.remote.dynamicCordisRunner.inventory();if(!answered.ok)throw new Error(`${answered.error.code}: ${answered.error.message}`);return answered.value}};const inventory=createCordisInventory(port,error=>{console.error(`[ui-cordis] reading the Cordis inventory failed:`,error)});';
    const minInvReplace =
      'inventory:async()=>{const fn=ctx.remote?.dynamicCordisRunner?.inventory;if(typeof fn!=="function")return[];const answered=await fn.call(ctx.remote.dynamicCordisRunner).catch(()=>null);if(!answered?.ok){const errMsg=`${answered?.error?.code??""}: ${answered?.error?.message??""}`;if(!answered||errMsg.includes("Failed to fetch")||errMsg.includes("NetworkError")||errMsg.includes("gateway/cancelled")||errMsg.includes("aborted")||errMsg.includes("no active Connection"))return[];throw new Error(errMsg)}return Array.isArray(answered.value)?answered.value:[]}};const inventory=createCordisInventory(port,error=>{const msg=String(error?.message||error||"");if(msg.includes("Failed to fetch")||msg.includes("NetworkError")||msg.includes("gateway/cancelled")||msg.includes("aborted")||msg.includes("no active Connection")||msg.includes("dynamicCordisRunner"))return;console.error(`[ui-cordis] reading the Cordis inventory failed:`,error)});';
    if (ucCode.includes(minInvAnchor)) {
      ucCode = ucCode.replace(minInvAnchor, minInvReplace);
      fs.writeFileSync(uiCordisClientPath, ucCode, 'utf8');
    }
  }

  // 6. dsh-client-ui-session/lib/client.js:
  //    - Honor globalThis.__dshMainRetainedSessionId and expose globalThis.__dshPublishMain in minified rc.3
  const uiSessionClientPath = path.join(nmScopeDir, 'dsh-client-ui-session/lib/client.js');
  if (fs.existsSync(uiSessionClientPath)) {
    let usCode = fs.readFileSync(uiSessionClientPath, 'utf8');
    const minPubAnchor =
      'publishMain(){if(!this.active)return;const byId=this.sessions.list.getSnapshot().byId;const currentId=this.current.value.key;const nextId=currentId!==void 0&&(this.sessions.retainInfo(currentId).getSnapshot().retainedBy.mainView??0)>0?currentId:Object.values(byId).find(candidate=>(candidate.retainedBy.mainView??0)>0)?.id;';
    const minPubReplace =
      'publishMain(){globalThis.__dshPublishMain=()=>this.publishMain();if(!this.active)return;const byId=this.sessions.list.getSnapshot().byId;const currentId=this.current.value.key;const retainedId=globalThis.__dshMainRetainedSessionId;const isClientMainRetained=id=>id!==void 0&&(this.sessions.retainInfo(id).getSnapshot().retainedBy.mainView??0)>0;const nextId=isClientMainRetained(currentId)?currentId:isClientMainRetained(retainedId)?retainedId:Object.values(byId).find(candidate=>isClientMainRetained(candidate.id)||(candidate.retainedBy.mainView??0)>0)?.id;';
    if (usCode.includes(minPubAnchor)) {
      usCode = usCode.replace(minPubAnchor, minPubReplace);
      fs.writeFileSync(uiSessionClientPath, usCode, 'utf8');
    }
  }

  // 7. dsh-client-ui-layout/lib/client.js:
  //    - Eliminate synchronous getComputedStyle(body).backgroundColor reflow during ThemePresenter.apply
  const uiLayoutClientPath = path.join(nmScopeDir, 'dsh-client-ui-layout/lib/client.js');
  if (fs.existsSync(uiLayoutClientPath)) {
    let ulCode = fs.readFileSync(uiLayoutClientPath, 'utf8');
    const syncReflowAnchor = 'this.themeColorMeta.content=getComputedStyle(body).backgroundColor;';
    const syncReflowReplace = 'this.themeColorMeta.content=scheme==="dark"?"#151517":"#ffffff";';
    if (ulCode.includes(syncReflowAnchor)) {
      ulCode = ulCode.replace(syncReflowAnchor, syncReflowReplace);
      fs.writeFileSync(uiLayoutClientPath, ulCode, 'utf8');
    }
  }

  // 8. dsh-client-ui-workspace/lib/client.js (0.2.2-rc.3 minified bundle):
  //    - Connect left sidebar conversations and top BrowserTaskTabsBar two-way:
  //      * Show all open blank ("新会话") and titled conversations in the left sidebar in tab order
  //      * Always mint a fresh session on "新会话" (reuseBlank: false) and register a corresponding top tab
  //      * Keep selection, custom titles, tab close, and session archive synchronized in real time
  const uiWorkspaceClientPath = path.join(nmScopeDir, 'dsh-client-ui-workspace/lib/client.js');
  if (fs.existsSync(uiWorkspaceClientPath)) {
    let wsCode = fs.readFileSync(uiWorkspaceClientPath, 'utf8');
    let wsChanged = false;

    const replaceOnce = (anchor: string, replacement: string) => {
      if (wsCode.includes(anchor)) {
        wsCode = wsCode.replace(anchor, replacement);
        wsChanged = true;
      }
    };

    const helperFn =
      'function __dshMainSessionId(list){const retained=globalThis.__dshMainRetainedSessionId??globalThis.__dshBrowserTabsStore?.activeSessionId;if(retained&&list?.byId?.[retained])return retained;return Object.values(list.byId).find(session=>(session.retainedBy.mainView??0)>0)?.id}';

    replaceOnce(
      'function mainSessionId(list){return Object.values(list.byId).find(session=>(session.retainedBy.mainView??0)>0)?.id}',
      `${helperFn}function mainSessionId(list){return __dshMainSessionId(list)}`,
    );
    // Self-heal earlier broken patch if already present on disk
    replaceOnce(
      'function mainSessionId(list){const retained=globalThis.__dshMainRetainedSessionId??globalThis.__dshBrowserTabsStore?.activeSessionId;if(retained&&list?.byId?.[retained])return retained;return mainSessionId(list)}',
      `${helperFn}function mainSessionId(list){return __dshMainSessionId(list)}`,
    );
    replaceOnce(
      'const mainSessionId=mainSessionId(list);',
      'const mainSessionId=__dshMainSessionId(list);',
    );

    const inlineMainViewExpr =
      'Object.values(list.byId).find(session=>(session.retainedBy.mainView??0)>0)?.id';
    const helperEndIdx = wsCode.indexOf('function mainSessionId(list){return __dshMainSessionId(list)}');
    if (helperEndIdx !== -1) {
      const splitAt = helperEndIdx + 'function mainSessionId(list){return __dshMainSessionId(list)}'.length;
      const head = wsCode.slice(0, splitAt);
      const tail = wsCode.slice(splitAt);
      if (tail.includes(inlineMainViewExpr)) {
        wsCode = head + tail.replaceAll(inlineMainViewExpr, '__dshMainSessionId(list)');
        wsChanged = true;
      }
    }

    replaceOnce(
      'function orderByRecency(sessionIds,summaries){return sessionIds.flatMap(id=>{const summary=summaries[id];if(summary===void 0)return[];return[{id,rank:summary.updatedAt}]}).sort((a,b)=>{if(a.rank!==b.rank)return b.rank-a.rank;return a.id<b.id?-1:1}).map(member=>member.id)}',
      'function orderByRecency(sessionIds,summaries){const base=[...sessionIds].reverse().filter(id=>summaries[id]!==void 0);const tabOrder=globalThis.__dshBrowserTabsStore?.order;if(!Array.isArray(tabOrder)||tabOrder.length===0)return base;const baseSet=new Set(base);const fromTabs=tabOrder.filter(id=>baseSet.has(id));const rest=base.filter(id=>!fromTabs.includes(id));return[...fromTabs,...rest]}',
    );

    replaceOnce(
      'function pinCurrentBlank(order,currentBlank){if(currentBlank===void 0)return[...order];return[currentBlank,...order.filter(id=>id!==currentBlank)]}',
      'function pinCurrentBlank(order,_currentBlank){return[...order]}',
    );

    replaceOnce(
      'function sessionVisible(session,current,archived,archivedFilter){if(session.origin===`subagent`)return false;if(session.blank&&session.id!==current)return false;switch(archivedFilter){case`default`:return!archived.has(session.id);case`show`:return true;case`only`:return archived.has(session.id);default:return assertNever$1(archivedFilter)}}',
      'function sessionVisible(session,_current,archived,archivedFilter){if(session.origin===`subagent`)return false;if(globalThis.__dshGroupHubStore?.getRoomForSession?.(session.id))return false;const tabStore=globalThis.__dshBrowserTabsStore;if(tabStore){if(tabStore.closedIds.has(session.id))return archivedFilter===`show`||archivedFilter===`only`;if(tabStore.noTabsHomeMode&&(session.id===tabStore.homeStandbySessionId||session.blank))return false}switch(archivedFilter){case`default`:return!archived.has(session.id);case`show`:return true;case`only`:return archived.has(session.id);default:return assertNever$1(archivedFilter)}}',
    );

    replaceOnce(
      'function sectionMembers(members,pinned,archived){const placeholders=[];const leading=[];const rest=[];for(const member of members)if(member.blank)placeholders.push(member);else if(!archived.has(member.id)&&pinned.has(member.id))leading.push(member);else rest.push(member);return[...placeholders,...leading,...rest]}',
      'function sectionMembers(members,pinned,archived){const leading=[];const rest=[];for(const member of members)if(!archived.has(member.id)&&pinned.has(member.id))leading.push(member);else rest.push(member);return[...leading,...rest]}',
    );

    replaceOnce(
      'function sessionTitle(session){return session.blank?``:session.title?.trim()??``}',
      'function sessionTitle(session){const custom=globalThis.__dshBrowserTabsStore?.getCustomTitle?.(session.id);if(custom)return custom;return session.title?.trim()||(session.blank?``:``)}',
    );

    replaceOnce(
      'function groupByWorkspace(list,workspaces,archived,archivedFilter,ungroupedOrder){const current=mainSessionId(list);const groups=[];const accounted=new Set;for(const workspace of workspaces){const members=[];for(const id of workspace.sessionIds){const summary=list.byId[id];if(summary===void 0)continue;accounted.add(id);if(!sessionVisible(summary,current,archived,archivedFilter))continue;members.push(summary)}if(archivedFilter===`only`&&members.length===0)continue;groups.push(buildGroup(workspace.workspaceId,workspace.workspaceId,workspace.path,Date.parse(workspace.createdAt),workspace.title,members))}const stray=list.ids.map(id=>list.byId[id]).filter(s=>s!==void 0&&!accounted.has(s.id)&&sessionVisible(s,current,archived,archivedFilter));if(stray.length>0)groups.push(buildGroup(``,void 0,void 0,void 0,``,orderedUngrouped(stray,ungroupedOrder,list.byId)));return groups}',
      'function groupByWorkspace(list,workspaces,archived,archivedFilter,ungroupedOrder){const current=mainSessionId(list);const groups=[];const accounted=new Set;const explicitIds=new Set(workspaces.flatMap(w=>w.sessionIds));for(const workspace of workspaces){const members=[];const extraIds=list.ids.filter(id=>!explicitIds.has(id)&&list.byId[id]?.cwd===workspace.path);const candidateIds=[...workspace.sessionIds,...extraIds];for(const id of candidateIds){const summary=list.byId[id];if(summary===void 0||accounted.has(id))continue;accounted.add(id);if(!sessionVisible(summary,current,archived,archivedFilter))continue;members.push(summary)}if(archivedFilter===`only`&&members.length===0)continue;groups.push(buildGroup(workspace.workspaceId,workspace.workspaceId,workspace.path,Date.parse(workspace.createdAt),workspace.title,members))}const wsPaths=new Set(workspaces.map(w=>w.path));const stray=list.ids.map(id=>list.byId[id]).filter(s=>s!==void 0&&!s.blank&&!accounted.has(s.id)&&!wsPaths.has(s.cwd)&&sessionVisible(s,current,archived,archivedFilter));if(stray.length>0)groups.push(buildGroup(``,void 0,void 0,void 0,``,orderedUngrouped(stray,ungroupedOrder,list.byId)));return groups}',
    );

    replaceOnce(
      'const ungroupedMemberIds=(0,react.useMemo)(()=>{const accounted=new Set(workspaces.flatMap(workspace=>workspace.sessionIds));return list.ids.filter(id=>list.byId[id]!==void 0&&!accounted.has(id))},[list,workspaces]);const orderState=(0,react.useMemo)(()=>({pinnedSessionIds,archivedSessionIds}),[archivedSessionIds,pinnedSessionIds]);const rowState=(0,react.useMemo)(()=>({...orderState,archivedFilter}),[orderState,archivedFilter]);const flatMemberIds=(0,react.useMemo)(()=>sessionMemberIds(list),[list]);const orderedWorkspaces=(0,react.useMemo)(()=>workspaces.map(workspace=>{const memberIds=workspace.sessionIds;const baseOrder=orderBy===`updated`?orderByRecency(memberIds,list.byId):reconcileManualOrder(memberIds,sessionOrderByAccount[workspace.workspaceId],list.byId,orderState);return{...workspace,sessionIds:pinCurrentBlank(baseOrder,currentBlank!==void 0&&memberIds.includes(currentBlank)?currentBlank:void 0)}}),[currentBlank,list.byId,orderBy,orderState,sessionOrderByAccount,workspaces]);',
      'const tabStoreRev=(0,react.useSyncExternalStore)(cb=>globalThis.__dshBrowserTabsStore?.subscribe?globalThis.__dshBrowserTabsStore.subscribe(cb):()=>{},()=>globalThis.__dshBrowserTabsStore?.getSnapshot?globalThis.__dshBrowserTabsStore.getSnapshot():0);void tabStoreRev;const ungroupedMemberIds=(0,react.useMemo)(()=>{const accounted=new Set(workspaces.flatMap(workspace=>workspace.sessionIds));const wsPaths=new Set(workspaces.map(workspace=>workspace.path));return list.ids.filter(id=>{const s=list.byId[id];return s!==void 0&&!s.blank&&!accounted.has(id)&&!wsPaths.has(s.cwd)})},[list,workspaces,tabStoreRev]);const orderState=(0,react.useMemo)(()=>({pinnedSessionIds,archivedSessionIds}),[archivedSessionIds,pinnedSessionIds]);const rowState=(0,react.useMemo)(()=>({...orderState,archivedFilter,tabStoreRev}),[orderState,archivedFilter,tabStoreRev]);const flatMemberIds=(0,react.useMemo)(()=>sessionMemberIds(list),[list,tabStoreRev]);const orderedWorkspaces=(0,react.useMemo)(()=>{const explicitWsIds=new Set(workspaces.flatMap(w=>w.sessionIds));return workspaces.map(workspace=>{const extraIds=list.ids.filter(id=>!explicitWsIds.has(id)&&list.byId[id]?.cwd===workspace.path);const memberIds=[...extraIds.reverse(),...workspace.sessionIds];const baseOrder=orderBy===`updated`?orderByRecency(memberIds,list.byId):reconcileManualOrder(memberIds,sessionOrderByAccount[workspace.workspaceId],list.byId,orderState);return{...workspace,sessionIds:pinCurrentBlank(baseOrder,currentBlank!==void 0&&memberIds.includes(currentBlank)?currentBlank:void 0)}})},[currentBlank,list.byId,list.ids,orderBy,orderState,sessionOrderByAccount,workspaces,tabStoreRev]);',
    );

    replaceOnce(
      'async connectBlank(workspaceId,reuse){const workspace=this.workspaces.list.getSnapshot().items.find(item=>item.workspaceId===workspaceId);if(workspace===void 0)throw new Error(`uiWorkspace.connectWorkspace: unknown workspace ${workspaceId}`);const inflight=this.connecting.get(workspaceId);if(inflight!==void 0&&inflight.agentPreset===reuse.agentPreset)return inflight.attempt;const attempt=this.createInWorkspace(workspace,reuse).finally(()=>{if(this.connecting.get(workspaceId)?.attempt===attempt)this.connecting.delete(workspaceId)});this.connecting.set(workspaceId,{agentPreset:reuse.agentPreset,attempt});return attempt}',
      'async connectBlank(workspaceId,reuse={}){const workspace=this.workspaces.list.getSnapshot().items.find(item=>item.workspaceId===workspaceId);if(workspace===void 0)throw new Error(`uiWorkspace.connectWorkspace: unknown workspace ${workspaceId}`);if(reuse?.reuseBlank!==false){const inflight=this.connecting.get(workspaceId);if(inflight!==void 0&&inflight.agentPreset===reuse?.agentPreset)return inflight.attempt}const attempt=this.createInWorkspace(workspace,reuse).finally(()=>{if(this.connecting.get(workspaceId)?.attempt===attempt)this.connecting.delete(workspaceId)});if(reuse?.reuseBlank!==false)this.connecting.set(workspaceId,{agentPreset:reuse?.agentPreset,attempt});return attempt}',
    );

    replaceOnce(
      'createInWorkspace(workspace,options){const archived=this.workspaces.list.getSnapshot().archivedSessionIds;const sessions=this.sessions.list.getSnapshot();const blank=sessions.ids.find(id=>{const summary=sessions.byId[id];const listed=summary?.projectionValues?.agentPreset;return summary!==void 0&&summary.blank&&summary.cwd===workspace.path&&workspace.sessionIds.includes(id)&&!archived.includes(id)&&(options.agentPreset===void 0||typeof listed!==`string`||listed===options.agentPreset)});return this.createNamed({workspaceId:workspace.workspaceId,...blank===void 0?{}:{sessionId:blank},...options.agentPreset===void 0?{}:{agentPreset:options.agentPreset}})}',
      'createInWorkspace(workspace,options={}){const archived=this.workspaces.list.getSnapshot().archivedSessionIds;const sessions=this.sessions.list.getSnapshot();const blank=options?.reuseBlank===false?void 0:sessions.ids.find(id=>{const summary=sessions.byId[id];const listed=summary?.projectionValues?.agentPreset;return summary!==void 0&&summary.blank&&summary.cwd===workspace.path&&workspace.sessionIds.includes(id)&&!archived.includes(id)&&(options?.agentPreset===void 0||typeof listed!==`string`||listed===options.agentPreset)});return this.createNamed({workspaceId:workspace.workspaceId,...blank===void 0?{}:{sessionId:blank},...options?.agentPreset===void 0?{}:{agentPreset:options.agentPreset}}).then(sessionId=>{globalThis.__dshBrowserTabsStore?.resolveOptimisticTab?.(sessionId);return sessionId})}',
    );

    replaceOnce(
      'startSession(workspaceId,options){const{agentPreset,...draft}=options??{};const draftOptions=options===void 0?void 0:draft;const initializeDraft=draftOptions!==void 0&&(draftOptions.prompt!==void 0||(draftOptions.whenDraftExists??(draftOptions.clearPreviousDraft===true?`replace`:`keep`))===`replace`);const workspace=this.workspaces.list.getSnapshot();const sessions=this.sessions.list.getSnapshot();const current=this.mainReference?.sessionId;const currentWorkspaceId=current===void 0?void 0:workspace.items.find(item=>item.sessionIds.includes(current))?.workspaceId;const recent=workspace.phase===`ready`&&sessions.phase===`ready`?recentWorkspace(workspace.items,sessions.byId):void 0;const target=workspaceId??currentWorkspaceId??recent;if(target===void 0){if(initializeDraft){this.notify({kind:`createFailed`,message:this.ctx.locale.bind(`workspace`)(`draft.workspaceRequired`)});return}this.clearMain();return}this.openWorkspace(target,initializeDraft?id=>{const binding=this.sessions.binding(id);if(binding===void 0)this.draftPreparationFailed();this.prepareDraft(binding,draftOptions)}:void 0,agentPreset===void 0?{}:{agentPreset}).catch(reason=>{console.warn(`new session failed:`,reason)})}',
      'startSession(workspaceId,options){const{agentPreset,reuseBlank,__fromCreateNewTab,...draft}=options??{};const draftOptions=options===void 0?void 0:draft;const initializeDraft=draftOptions!==void 0&&(draftOptions.prompt!==void 0||(draftOptions.whenDraftExists??(draftOptions.clearPreviousDraft===true?`replace`:`keep`))===`replace`);if(!__fromCreateNewTab&&!initializeDraft&&typeof globalThis.__dshCreateNewTab===`function`){globalThis.__dshCreateNewTab(this.mainReference?.sessionId,{workspaceId,agentPreset});return}const workspace=this.workspaces.list.getSnapshot();const sessions=this.sessions.list.getSnapshot();const current=this.mainReference?.sessionId;const currentWorkspaceId=current===void 0?void 0:workspace.items.find(item=>item.sessionIds.includes(current))?.workspaceId;const recent=workspace.phase===`ready`&&sessions.phase===`ready`?recentWorkspace(workspace.items,sessions.byId):void 0;const target=workspaceId??currentWorkspaceId??recent??workspace.items[0]?.workspaceId;if(target===void 0){if(initializeDraft){this.notify({kind:`createFailed`,message:this.ctx.locale.bind(`workspace`)(`draft.workspaceRequired`)});return}this.clearMain();return}return this.openWorkspace(target,initializeDraft?id=>{const binding=this.sessions.binding(id);if(binding===void 0)this.draftPreparationFailed();this.prepareDraft(binding,draftOptions)}:void 0,{...agentPreset===void 0?{}:{agentPreset},reuseBlank:reuseBlank??false}).catch(reason=>{console.warn(`new session failed:`,reason)})}',
    );

    replaceOnce(
      'async archiveSession(sessionId,options={}){await this.workspaces.archiveSession(sessionId,options);if(this.mainReference?.sessionId===sessionId)this.clearMain()}',
      'async archiveSession(sessionId,options={}){const tabStore=globalThis.__dshBrowserTabsStore;if(tabStore){tabStore.closedIds.add(sessionId);const oi=tabStore.order.indexOf(sessionId);if(oi!==-1)tabStore.order.splice(oi,1);tabStore.emit(true)}await this.workspaces.archiveSession(sessionId,options);if(this.mainReference?.sessionId===sessionId)this.clearArchivedCurrent()}',
    );

    replaceOnce(
      'async unarchiveSession(sessionId){await this.workspaces.unarchiveSession(sessionId)}',
      'async unarchiveSession(sessionId){const tabStore=globalThis.__dshBrowserTabsStore;if(tabStore){tabStore.closedIds.delete(sessionId);tabStore.noTabsHomeMode=false;tabStore.emit(true)}await this.workspaces.unarchiveSession(sessionId)}',
    );

    const clearArchivedAnchor =
      'clearArchivedCurrent(){const current=this.mainReference?.sessionId;if(current===void 0||!this.workspaces.list.getSnapshot().archivedSessionIds.includes(current))return false;this.clearMain();return true}';
    const clearArchivedPrev =
      'clearArchivedCurrent(){const current=this.mainReference?.sessionId;const wsSnap=this.workspaces.list.getSnapshot();if(current===void 0||!wsSnap.archivedSessionIds.includes(current))return false;this.clearMain();const tabStore=globalThis.__dshBrowserTabsStore;const sessSnap=this.sessions.list.getSnapshot();const archivedSet=new Set(wsSnap.archivedSessionIds);const closedSet=tabStore?.closedIds??new Set;const remaining=sessSnap.ids.filter(id=>id!==current&&!archivedSet.has(id)&&!closedSet.has(id)&&sessSnap.byId[id]?.origin!==`subagent`);if(remaining.length>0){this.openSession(remaining[remaining.length-1])}else{this.startSession(wsSnap.items[0]?.workspaceId,{reuseBlank:false})}return true}';
    const clearArchivedNext =
      'clearArchivedCurrent(){const current=this.mainReference?.sessionId;const wsSnap=this.workspaces.list.getSnapshot();if(current===void 0||!wsSnap.archivedSessionIds.includes(current))return false;this.clearMain();const tabStore=globalThis.__dshBrowserTabsStore;const gStore=globalThis.__dshGroupHubStore;const sessSnap=this.sessions.list.getSnapshot();const archivedSet=new Set(wsSnap.archivedSessionIds);const closedSet=tabStore?.closedIds??new Set;const remaining=sessSnap.ids.filter(id=>id!==current&&!archivedSet.has(id)&&!closedSet.has(id)&&sessSnap.byId[id]?.origin!==`subagent`&&!gStore?.getRoomForSession?.(id));if(remaining.length>0){this.openSession(remaining[remaining.length-1])}else{const openRoomTab=tabStore?.order?.find?.(t=>typeof t===`string`&&t.startsWith(`__room__:`)&&!closedSet.has(t));if(openRoomTab&&gStore?.enterGroupRoom){gStore.enterGroupRoom(openRoomTab.slice(`__room__:`.length),{workspaces:wsSnap.items,startSession:(w,o)=>this.startSession(w,o),open:s=>this.openSession(s),list:sessSnap})}else if(tabStore){tabStore.activeSessionId=``;tabStore.optimisticActiveId=void 0;if(!(gStore?.rooms?.some?.(r=>r?.id&&!closedSet.has(`__room__:`+r.id)))){tabStore.noTabsHomeMode=true}tabStore.emit(true)}}return true}';
    replaceOnce(clearArchivedAnchor, clearArchivedNext);
    replaceOnce(clearArchivedPrev, clearArchivedNext);

    replaceOnce(
      'clearMain(){const previous=this.mainReference;this.mainReference=void 0;this.selection.set({});previous?.release();this.ctx.layout.selectPanel(null)}',
      'clearMain(){const previous=this.mainReference;this.mainReference=void 0;globalThis.__dshMainRetainedSessionId=void 0;globalThis.__dshActiveSessionId=void 0;this.selection.set({});previous?.release();globalThis.__dshPublishMain?.();this.ctx.layout.selectPanel(null)}',
    );

    const replaceMainAnchor =
      'replaceMain(target,signal,panel,beforeOpen){signal.throwIfAborted();const reference=this.sessions.retain(target,{source:`mainView`});try{signal.throwIfAborted();beforeOpen?.(reference.sessionId);if(signal.aborted){reference.release();return}const subagentAddress=typeof target===`string`?this.sessions.subagentAddress(reference.sessionId):target;this.selection.set({sessionId:reference.sessionId,...subagentAddress===void 0?{}:{subagentAddress}})}catch(error){reference.release();throw error}const previous=this.mainReference;this.mainReference=reference;previous?.release();if(panel===`reveal`)this.ctx.layout.selectPanel(null)}';
    const replaceMainPrev =
      'replaceMain(target,signal,panel,beforeOpen){signal.throwIfAborted();const reference=this.sessions.retain(target,{source:`mainView`});try{signal.throwIfAborted();globalThis.__dshBrowserTabsStore?.resolveOptimisticTab?.(reference.sessionId);globalThis.__dshGroupHubStore?.syncActiveTabSession?.(reference.sessionId);beforeOpen?.(reference.sessionId);if(signal.aborted){reference.release();return}const subagentAddress=typeof target===`string`?this.sessions.subagentAddress(reference.sessionId):target;this.selection.set({sessionId:reference.sessionId,...subagentAddress===void 0?{}:{subagentAddress}})}catch(error){reference.release();throw error}const previous=this.mainReference;this.mainReference=reference;globalThis.__dshMainRetainedSessionId=reference.sessionId;globalThis.__dshActiveSessionId=reference.sessionId;const tabStore=globalThis.__dshBrowserTabsStore;if(tabStore){tabStore.closedIds.delete(reference.sessionId);if(!tabStore.order.includes(reference.sessionId))tabStore.order.push(reference.sessionId);tabStore.activeSessionId=reference.sessionId;tabStore.optimisticActiveId=void 0;tabStore.emit(true)}previous?.release();globalThis.__dshPublishMain?.();if(panel===`reveal`)this.ctx.layout.selectPanel(null)}';
    const replaceMainPrev2 =
      'replaceMain(target,signal,panel,beforeOpen){signal.throwIfAborted();const reference=this.sessions.retain(target,{source:`mainView`});const prevSessionId=this.mainReference?.sessionId;try{signal.throwIfAborted();globalThis.__dshBrowserTabsStore?.resolveOptimisticTab?.(reference.sessionId);globalThis.__dshGroupHubStore?.syncActiveTabSession?.(reference.sessionId);beforeOpen?.(reference.sessionId);if(signal.aborted){reference.release();return}const subagentAddress=typeof target===`string`?this.sessions.subagentAddress(reference.sessionId):target;this.selection.set({sessionId:reference.sessionId,...subagentAddress===void 0?{}:{subagentAddress}})}catch(error){reference.release();throw error}const previous=this.mainReference;this.mainReference=reference;globalThis.__dshMainRetainedSessionId=reference.sessionId;globalThis.__dshActiveSessionId=reference.sessionId;if(prevSessionId&&prevSessionId!==reference.sessionId){globalThis.__dshTriggerSessionTransition?.(prevSessionId,reference.sessionId,`sidebar`)}const tabStore=globalThis.__dshBrowserTabsStore;if(tabStore){tabStore.closedIds.delete(reference.sessionId);if(!tabStore.order.includes(reference.sessionId))tabStore.order.push(reference.sessionId);tabStore.activeSessionId=reference.sessionId;tabStore.optimisticActiveId=void 0;tabStore.emit(true)}previous?.release();globalThis.__dshPublishMain?.();if(panel===`reveal`)this.ctx.layout.selectPanel(null)}';
    const replaceMainNext =
      'replaceMain(target,signal,panel,beforeOpen){signal.throwIfAborted();const reference=this.sessions.retain(target,{source:`mainView`});const prevSessionId=this.mainReference?.sessionId;try{signal.throwIfAborted();globalThis.__dshBrowserTabsStore?.resolveOptimisticTab?.(reference.sessionId);globalThis.__dshGroupHubStore?.syncActiveTabSession?.(reference.sessionId);beforeOpen?.(reference.sessionId);if(signal.aborted){reference.release();return}const subagentAddress=typeof target===`string`?this.sessions.subagentAddress(reference.sessionId):target;this.selection.set({sessionId:reference.sessionId,...subagentAddress===void 0?{}:{subagentAddress}})}catch(error){reference.release();throw error}const previous=this.mainReference;this.mainReference=reference;globalThis.__dshMainRetainedSessionId=reference.sessionId;globalThis.__dshActiveSessionId=reference.sessionId;if(prevSessionId&&prevSessionId!==reference.sessionId){globalThis.__dshTriggerSessionTransition?.(prevSessionId,reference.sessionId,`sidebar`)}const tabStore=globalThis.__dshBrowserTabsStore;if(tabStore){const boundRoom=globalThis.__dshGroupHubStore?.getRoomForSession?.(reference.sessionId);const orderKey=boundRoom?`__room__:`+boundRoom:reference.sessionId;tabStore.closedIds.delete(orderKey);if(!boundRoom)tabStore.closedIds.delete(reference.sessionId);if(!tabStore.order.includes(orderKey))tabStore.order.push(orderKey);tabStore.activeSessionId=reference.sessionId;tabStore.optimisticActiveId=void 0;tabStore.emit(true)}previous?.release();globalThis.__dshPublishMain?.();if(panel===`reveal`)this.ctx.layout.selectPanel(null)}';
    replaceOnce(replaceMainAnchor, replaceMainNext);
    replaceOnce(replaceMainPrev, replaceMainNext);
    replaceOnce(replaceMainPrev2, replaceMainNext);

    replaceOnce(
      'openSession(target){this.replaceMain(target,this.lifetime.signal,`reveal`)}',
      'openSession(target){if(!target)return;const nav=AbortSignal.any([this.ctx.layout.beginNavigation(),this.lifetime.signal]);this.replaceMain(target,nav,`reveal`)}',
    );

    replaceOnce(
      'const renameSession=async(sessionId,title)=>{const result=await sessions.using(sessionId,{source:`workspaceOperation`},reference=>reference.binding.session.rename(title));if(!result.ok)throw new Error(result.error.message)};',
      'const renameSession=async(sessionId,title)=>{globalThis.__dshBrowserTabsStore?.setCustomTitle?.(sessionId,title);const result=await sessions.using(sessionId,{source:`workspaceOperation`},reference=>reference.binding.session.rename(title));if(!result.ok)throw new Error(result.error.message)};',
    );

    if (wsChanged) {
      fs.writeFileSync(uiWorkspaceClientPath, wsCode, 'utf8');
    }
  }

  // 9. dsh-client-ui-renderer/lib/client.js:
  //    - Keep the outer conversation shell (`main.conversation`, `conversation.header`, main
  //      `conversation.content`), hero preset button (`conversation.hero.agentPreset`), and
  //      composer card (`conversation.composer.bar`, `conversation.input.attachments`) persistently
  //      mounted across session switches so switching sessions never triggers a DOM unmount/flash.
  const uiRendererClientPath = path.join(nmScopeDir, 'dsh-client-ui-renderer/lib/client.js');
  if (fs.existsSync(uiRendererClientPath)) {
    let rCode = fs.readFileSync(uiRendererClientPath, 'utf8');
    let rChanged = false;

    const sessionMaybeAnchor =
      'function SessionMaybeEntry({entry,ownerProps,slotKey,slotInjected,hookContext,hasHookContext,children}){const binding=useScopeBinding();const epoch=useMaybeIncarnation(binding);return(0,react_jsx_runtime.jsx)(SessionMaybeEntryBody,{entry,ownerProps,binding,slotKey,slotInjected,hookContext,hasHookContext,children},epoch)}';
    const sessionMaybePrev =
      'function SessionMaybeEntry({entry,ownerProps,slotKey,slotInjected,hookContext,hasHookContext,children}){const binding=useScopeBinding();const epoch=useMaybeIncarnation(binding);const keepMounted=slotKey===`main.conversation`||slotKey===`conversation.header`;return(0,react_jsx_runtime.jsx)(SessionMaybeEntryBody,{entry,ownerProps,binding,slotKey,slotInjected,hookContext,hasHookContext,children},keepMounted?`stable`:epoch)}';
    const sessionMaybeReplace =
      'function SessionMaybeEntry({entry,ownerProps,slotKey,slotInjected,hookContext,hasHookContext,children}){const binding=useScopeBinding();const epoch=useMaybeIncarnation(binding);const keepMounted=slotKey===`main.conversation`||slotKey===`conversation.header`||slotKey===`conversation.hero.agentPreset`||slotKey===`conversation.composer.bar`||slotKey===`conversation.input.attachments`;return(0,react_jsx_runtime.jsx)(SessionMaybeEntryBody,{entry,ownerProps,binding,slotKey,slotInjected,hookContext,hasHookContext,children},keepMounted?`stable`:epoch)}';
    if (rCode.includes(sessionMaybeAnchor)) {
      rCode = rCode.replace(sessionMaybeAnchor, sessionMaybeReplace);
      rChanged = true;
    } else if (rCode.includes(sessionMaybePrev)) {
      rCode = rCode.replace(sessionMaybePrev, sessionMaybeReplace);
      rChanged = true;
    }

    const factoryOccAnchor =
      'function FactoryOccurrence({definition,inputProps,selected,caller,binding,maybeEpoch}){if(definition.scope===`root`)return(0,react_jsx_runtime.jsx)(FactoryOccurrenceBody,{definition,inputProps,selected,caller});if(definition.scope===`session`){if(binding.key===void 0)throw new SlotAssemblyError(`strict session factory \'${definition.name}\' rendered without a scope binding`);return(0,react_jsx_runtime.jsx)(FactoryOccurrenceBody,{definition,inputProps,selected,caller,scopeBinding:binding},sessionGenerationKeyOf(binding))}return(0,react_jsx_runtime.jsx)(FactoryOccurrenceBody,{definition,inputProps,selected,caller,scopeBinding:binding},maybeEpoch)}';
    const factoryOccReplace =
      'function FactoryOccurrence({definition,inputProps,selected,caller,binding,maybeEpoch}){if(definition.scope===`root`)return(0,react_jsx_runtime.jsx)(FactoryOccurrenceBody,{definition,inputProps,selected,caller});if(definition.scope===`session`){if(binding.key===void 0)throw new SlotAssemblyError(`strict session factory \'${definition.name}\' rendered without a scope binding`);return(0,react_jsx_runtime.jsx)(FactoryOccurrenceBody,{definition,inputProps,selected,caller,scopeBinding:binding},sessionGenerationKeyOf(binding))}const stableMain=definition.name===`conversation.content`&&inputProps?.variant===`main`;return(0,react_jsx_runtime.jsx)(FactoryOccurrenceBody,{definition,inputProps,selected,caller,scopeBinding:binding},stableMain?`stable`:maybeEpoch)}';
    if (rCode.includes(factoryOccAnchor)) {
      rCode = rCode.replace(factoryOccAnchor, factoryOccReplace);
      rChanged = true;
    }

    const scopeIdAnchor =
      'const scopeIdentity=definition.scope===`root`?`root`:definition.scope===`session`?binding.key===void 0?`session:absent`:`session:${sessionGenerationKeyOf(binding)}`:`session-maybe:${maybeEpoch}`;';
    const scopeIdReplace =
      'const scopeIdentity=definition.scope===`root`?`root`:definition.scope===`session`?binding.key===void 0?`session:absent`:`session:${sessionGenerationKeyOf(binding)}`:name===`conversation.content`&&inputProps?.variant===`main`?`session-maybe:stable`:`session-maybe:${maybeEpoch}`;';
    if (rCode.includes(scopeIdAnchor)) {
      rCode = rCode.replace(scopeIdAnchor, scopeIdReplace);
      rChanged = true;
    }

    if (rChanged) {
      fs.writeFileSync(uiRendererClientPath, rCode, 'utf8');
    }
  }

  // 10. dsh-client-ui-agent-preset/lib/client.js:
  //     - Preserve the last-ready preset label/options across brief async `seat.load()` windows
  //       when switching sessions so `.cubgiG_seat` never vanishes for a frame and pops back in.
  const uiAgentPresetClientPath = path.join(nmScopeDir, 'dsh-client-ui-agent-preset/lib/client.js');
  if (fs.existsSync(uiAgentPresetClientPath)) {
    let apCode = fs.readFileSync(uiAgentPresetClientPath, 'utf8');
    const apAnchor =
      'const options=(0,react.useMemo)(()=>state.options.filter(option=>developerTools||!requiresCodingTools(option)),[state.options,developerTools]);(0,react.useEffect)(()=>{setOpen(false)},[developerTools,options.length]);const chosen=state.options.find(option=>option.id===state.current);const label=(chosen===void 0?void 0:presetDisplayText(chosen,t))?.name??state.current;const ready=state.options.length>0&&state.current!==``;';
    const apReplace =
      'const rawOptions=(0,react.useMemo)(()=>state.options.filter(option=>developerTools||!requiresCodingTools(option)),[state.options,developerTools]);const lastReadyRef=(0,react.useRef)(null);const liveReady=state.options.length>0&&state.current!==``;const chosen=state.options.find(option=>option.id===state.current);const liveLabel=(chosen===void 0?void 0:presetDisplayText(chosen,t))?.name??state.current;if(liveReady){lastReadyRef.current={options:rawOptions,label:liveLabel,current:state.current}}const options=liveReady?rawOptions:lastReadyRef.current?.options??rawOptions;const label=liveReady?liveLabel:lastReadyRef.current?.label??liveLabel;const ready=liveReady||lastReadyRef.current!==null;(0,react.useEffect)(()=>{setOpen(false)},[developerTools,options.length,sessionId]);';
    if (apCode.includes(apAnchor)) {
      apCode = apCode.replace(apAnchor, apReplace);
      fs.writeFileSync(uiAgentPresetClientPath, apCode, 'utf8');
    }
  }
}

function extractTemplateBlock(source: string, startLine: number, hardEndLine: number): string {
  const lines = source.split('\n');
  let actualStart = startLine;
  if ((lines[actualStart - 1] ?? '').indexOf('`') === -1) {
    for (let offset = -5; offset <= 5; offset++) {
      const candidate = startLine + offset;
      if (candidate >= 1 && (lines[candidate - 1] ?? '').includes('= `')) {
        actualStart = candidate;
        break;
      }
    }
  }
  let end = hardEndLine;
  for (let i = Math.min(hardEndLine, lines.length); i >= actualStart; i--) {
    if (lines[i - 1].trimEnd().endsWith('`;')) {
      end = i;
      break;
    }
  }
  const first = lines[actualStart - 1] ?? '';
  const backtickAt = first.indexOf('`');
  if (backtickAt === -1) throw new Error(`template block start line ${actualStart} has no backtick`);
  const head = first.slice(backtickAt + 1);
  const tail = (lines[end - 1] ?? '').replace(/`;\s*$/, '');
  const body = [head, ...lines.slice(actualStart, end - 1), tail].join('\n');
  return body;
}

function evalTemplate(inner: string, scope: Record<string, string> = {}): string {
  const keys = Object.keys(scope);
  // eslint-disable-next-line no-new-func -- build-time template materialization
  const fn = new Function(...keys, 'return `' + inner + '`');
  return fn(...keys.map((k) => scope[k]));
}

function deriveCssClassMap(bundleCode: string, distinctiveKey: string, keys: string[], legacyHash: string): Record<string, string> {
  const hashMatch = bundleCode.match(new RegExp(`\\.([A-Za-z][\\w-]{0,7})_${distinctiveKey}(?![\\w-])`));
  if (!hashMatch) {
    console.warn(`[dsh-upstream-sync] distinctive key "${distinctiveKey}" not found; falling back to legacy hash "${legacyHash}"`);
    return Object.fromEntries(keys.map((key) => [key, legacyHash + '_' + key]));
  }
  const hash = hashMatch[1];
  const map: Record<string, string> = {};
  for (const key of keys) {
    const present = new RegExp(`\\.${hash}_${key}(?![\\w-])`).test(bundleCode);
    map[key] = hash + '_' + key;
    if (!present) console.warn(`[dsh-upstream-sync] class "${hash}_${key}" not found in bundle CSS (key: ${key})`);
  }
  return map;
}

function extractNamedTemplateBlock(source: string, constName: string): string {
  const lines = source.split('\n');
  const needle = `const ${constName} = \``;
  const startIdx = lines.findIndex((l) => l.includes(needle));
  if (startIdx === -1) {
    throw new Error(`template block const ${constName} not found`);
  }
  let endIdx = -1;
  for (let i = startIdx; i < lines.length; i++) {
    const trimmed = lines[i].trimEnd();
    if (trimmed.endsWith('`;') && !trimmed.endsWith('\\`;')) {
      endIdx = i;
      break;
    }
  }
  if (endIdx === -1) {
    throw new Error(`template block const ${constName} closing backtick not found`);
  }
  const first = lines[startIdx];
  const backtickAt = first.indexOf('`');
  const head = first.slice(backtickAt + 1);
  if (endIdx === startIdx) {
    return head.replace(/`;\s*$/, '');
  }
  const tail = lines[endIdx].replace(/`;\s*$/, '');
  return [head, ...lines.slice(startIdx + 1, endIdx), tail].join('\n');
}

function buildHarnessClientPlugin(rootDir: string, nmScopeDir: string): void {
  if (process.env.DSH_DISABLE_HARNESS_PLUGIN === '1') return;
  const vendorDir = path.join(rootDir, 'vendor/dsh-harness-community');
  const gluePath = path.join(vendorDir, 'glue.js');
  if (!fs.existsSync(gluePath)) return;

  const patchesSource = fs.readFileSync(path.join(rootDir, 'src/utils/dsh-client-patches.ts'), 'utf8');
  const sshSource = fs.readFileSync(path.join(rootDir, 'ssh/client-ui.ts'), 'utf8');
  // Locate the two exports by name instead of hardcoding line numbers — the
  // CSS block above the runtime template grows with every style addition and
  // a stale line boundary used to break the whole plugin build.
  const sshSourceLines = sshSource.split('\n');
  const sshRuntimeStartLine =
    sshSourceLines.findIndex((line) => line.startsWith('export const SSH_CLIENT_RUNTIME_COMPONENTS')) + 1;
  if (sshRuntimeStartLine <= 0) {
    throw new Error('Could not locate SSH_CLIENT_RUNTIME_COMPONENTS in ssh/client-ui.ts');
  }

  const sshBlock = evalTemplate(
    extractTemplateBlock(sshSource, sshRuntimeStartLine, sshSourceLines.length),
  );
  const tabsBlock = evalTemplate(
    extractNamedTemplateBlock(patchesSource, 'BROWSER_TASK_TABS_COMPONENT'),
    { SSH_CLIENT_RUNTIME_COMPONENTS: sshBlock },
  );
  const groupsBlock = evalTemplate(extractNamedTemplateBlock(patchesSource, 'workspaceGroupsSectionCode'));
  const hubBlock = evalTemplate(extractNamedTemplateBlock(patchesSource, 'SCHEDULE_GROUP_HUB_COMPONENT'));
  const groupBarBlock = evalTemplate(extractNamedTemplateBlock(patchesSource, 'groupRoomNativeBarCode'));

  // Custom tabs CSS (BROWSER_TAB_CSS_APPEND + SSH_CLIENT_CSS_APPEND) — quoted
  // string-concat consts, evaluated as JS expressions.
  const evalJsExpression = (expr: string): string =>
    // eslint-disable-next-line no-new-func -- build-time const materialization
    new Function('return (' + expr + ');')() as string;
  const sshCssSourceLines = sshSourceLines.slice(0, sshRuntimeStartLine - 1);
  const sshCssExpr = sshCssSourceLines
    .join('\n')
    .replace(/^export const SSH_CLIENT_CSS_APPEND\s*=/, '')
    .trimEnd()
    .replace(/;\s*$/, '');
  const sshCss = evalJsExpression(sshCssExpr);
  const browserCssMatch = patchesSource.match(
    /const BROWSER_TAB_CSS_APPEND\s*=([\s\S]*?)\+\s*SSH_CLIENT_CSS_APPEND;/,
  );
  if (!browserCssMatch) {
    throw new Error('Could not locate BROWSER_TAB_CSS_APPEND in dsh-client-patches.ts');
  }
  const browserTabCss = evalJsExpression(browserCssMatch[1].trim());

  const workspaceBundle = safeRead(path.join(nmScopeDir, 'dsh-client-ui-workspace/lib/client.js'));
  const conversationBundle = safeRead(path.join(nmScopeDir, 'dsh-client-ui-conversation/lib/client.js'));
  const scheduleBundle = safeRead(path.join(nmScopeDir, 'dsh-client-ui-schedule/lib/client.js'));

  const rowsKeys = ['projectRow', 'sessionRow', 'selected', 'slot', 'folder', 'chevron', 'arrowOpen', 'projectText', 'title', 'rowActions', 'iconButton', 'rowResting', 'time', 'timestamp'];
  const wbKeys = ['groupSection'];
  // browserTab* keys are the harness's own custom classes (BROWSER_TAB_CSS_APPEND),
  // always hardcoded to the stable wSkVaW_ prefix; conversation-module keys are derived.
  // `headerSessionless` was removed upstream in alpha.4; the patched
  // ConversationHeader no longer references it.
  const convDerivedKeys = ['header', 'headerBlank', 'headerLeading', 'titleRow'];
  const convCustomKeys = ['browserTab', 'browserTabActive', 'browserTabAdd', 'browserTabClose', 'browserTabDragging', 'browserTabRenameInput', 'browserTabTitle', 'browserTabWs', 'browserTabsBar'];
  const tmKeys = ['listPane', 'page', 'pageContent', 'pageHeading', 'pageScroll'];

  const legacyHash = 'wSkVaW';
  const classMaps = [
    workspaceBundle ? `var Rows_module_css_default = ${JSON.stringify(deriveCssClassMap(workspaceBundle, 'projectRow', rowsKeys, legacyHash))};` : '',
    workspaceBundle ? `var WorkspaceBrowser_module_css_default = ${JSON.stringify(deriveCssClassMap(workspaceBundle, 'groupSection', wbKeys, legacyHash))};` : '',
    conversationBundle
      ? `var ConversationRoot_module_css_default = ${JSON.stringify({
          ...deriveCssClassMap(conversationBundle, 'titleRow', convDerivedKeys, legacyHash),
          ...Object.fromEntries(convCustomKeys.map((k) => [k, legacyHash + '_' + k])),
        })};`
      : '',
    scheduleBundle ? `var TaskManagerPage_module_css_default = ${JSON.stringify(deriveCssClassMap(scheduleBundle, 'pageHeading', tmKeys, 'dt'))};` : '',
  ].join('\n');

  const glue = fs.readFileSync(gluePath, 'utf8');
  const assembled = glue
    .replaceAll('/*__CLASS_MAPS__*/', () => classMaps)
    .replaceAll('/*__BLOCK_SSH_RUNTIME__*/', () => '')
    .replaceAll('/*__BLOCK_TABS__*/', () => tabsBlock)
    .replaceAll('/*__BLOCK_GROUPS__*/', () => groupsBlock)
    .replaceAll('/*__BLOCK_HUB__*/', () => hubBlock)
    .replaceAll('/*__BLOCK_GROUP_BAR__*/', () => groupBarBlock)
    .replaceAll('/*__BLOCK_THEME_RUNTIME__*/', () => buildLuminexCanvasRuntimeCode())
    .replaceAll('__LUMINEX_CSS__', () => JSON.stringify(buildLuminexPresetCss() + '\n' + browserTabCss + '\n' + sshCss));

  // Syntax gate: fail loudly at boot instead of shipping a broken bundle.
  void new vm.Script(assembled, { filename: 'dsh-harness-community.client.js' });

  const targetDir = path.join(rootDir, 'node_modules/dsh-harness-community');
  // Content-aware mirror: the previous rm+cp+write re-created every file on
  // each boot, resetting ctime and bumping mtime. dsh-client-modules hashes
  // plugin artifacts from mtime/ctime/size (artifactRevision), so re-created
  // files minted fresh /plugins/ revisions on every session and voided the
  // browser's immutable cache. Copy/write only what differs so unchanged
  // files (and their timestamps) stay untouched; stale entries are pruned.
  fs.mkdirSync(targetDir, { recursive: true });
  const vendorFiles = new Map<string, string>();
  const collectVendorFiles = (dir: string, prefix: string): void => {
    for (const name of fs.readdirSync(dir)) {
      const p = path.join(dir, name);
      const st = fs.statSync(p);
      if (st.isDirectory()) collectVendorFiles(p, prefix ? `${prefix}/${name}` : name);
      else vendorFiles.set(prefix ? `${prefix}/${name}` : name, p);
    }
  };
  collectVendorFiles(vendorDir, '');
  const copyIfChanged = (abs: string, source: string): void => {
    try {
      if (fs.readFileSync(abs).equals(fs.readFileSync(source))) return;
    } catch {
      // target missing — fall through to the copy
    }
    fs.mkdirSync(path.dirname(abs), { recursive: true });
    fs.copyFileSync(source, abs);
  };
  for (const [rel, src] of vendorFiles) copyIfChanged(path.join(targetDir, rel), src);
  const clientPath = path.join(targetDir, 'client.js');
  const assembledBuf = Buffer.from(assembled, 'utf8');
  try {
    if (!fs.readFileSync(clientPath).equals(assembledBuf)) fs.writeFileSync(clientPath, assembledBuf);
  } catch {
    fs.writeFileSync(clientPath, assembledBuf);
  }
  const pruneStale = (dir: string, prefix: string): void => {
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const ent of entries) {
      const rel = prefix ? `${prefix}/${ent.name}` : ent.name;
      const p = path.join(dir, ent.name);
      if (ent.isDirectory()) pruneStale(p, rel);
      else if (!vendorFiles.has(rel) && rel !== 'client.js') fs.rmSync(p, { force: true });
    }
  };
  pruneStale(targetDir, '');

  const webAppDir = path.join(nmScopeDir, 'dsh-web-app');
  const webAppPkgPath = path.join(webAppDir, 'package.json');
  const webAppPresetsDir = path.join(webAppDir, 'presets');
  const patchSrc = path.join(vendorDir, 'cordis.patch.yml');
  if (fs.existsSync(webAppPresetsDir) && fs.existsSync(patchSrc)) {
    fs.copyFileSync(patchSrc, path.join(webAppPresetsDir, 'harness.patch.yml'));
  }
  if (fs.existsSync(webAppPkgPath)) {
    const pkg = JSON.parse(fs.readFileSync(webAppPkgPath, 'utf8'));
    let changed = false;
    const patches: string[] = pkg.dsh?.bundle?.patch ?? [];
    if (!patches.includes('./presets/harness.patch.yml')) {
      pkg.dsh = {
        ...pkg.dsh,
        bundle: {
          ...pkg.dsh?.bundle,
          patch: [...patches, './presets/harness.patch.yml'],
        },
      };
      changed = true;
    }
    if (pkg.dependencies?.['dsh-harness-community'] !== '1.0.0') {
      pkg.dependencies = {
        ...pkg.dependencies,
        'dsh-harness-community': '1.0.0',
      };
      changed = true;
    }
    if (changed) {
      fs.writeFileSync(webAppPkgPath, JSON.stringify(pkg, null, 2) + '\n', 'utf8');
    }
  }
}

function safeRead(filePath: string): string | null {
  try {
    return fs.readFileSync(filePath, 'utf8');
  } catch (_e) {
    return null;
  }
}

