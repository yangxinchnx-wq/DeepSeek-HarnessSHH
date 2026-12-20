// 上游同步注入用的多语言描述 / typert 远程协议 / CLI 脚本模板（字符串常量）。
export const WEB_SEARCH_LOCALES: Record<string, { meta: { title: string; description?: string } }> = {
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

export const MCP_MANAGER_LOCALES: Record<string, { meta: { title: string; description: string } }> = {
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

export const WEB_REMOTE_SPEC_CODE = `{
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

export const WEB_TYPERT_HOST_JS = `import { z } from "zod";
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

export const WEB_TYPERT_REMOTE_CLIENT_JS = `import { z } from "zod";
import { createTypertRemoteInfo } from "@deepseek-ai/dsh-typert-protocol/remote-info";

export const TYPERT_REMOTE = createTypertRemoteInfo(${WEB_REMOTE_SPEC_CODE}, z);
export default TYPERT_REMOTE;
`;

export const MCP_MANAGER_REMOTE_SPEC_CODE = `{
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

export const MCP_MANAGER_TYPERT_HOST_JS = `import { z } from "zod";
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

export const MCP_MANAGER_TYPERT_REMOTE_CLIENT_JS = `import { z } from "zod";
import { createTypertRemoteInfo } from "@deepseek-ai/dsh-typert-protocol/remote-info";

export const TYPERT_REMOTE = createTypertRemoteInfo(${MCP_MANAGER_REMOTE_SPEC_CODE}, z);
export default TYPERT_REMOTE;
`;

export const INSTALLED_BIN_JS = `#!/usr/bin/env node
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
