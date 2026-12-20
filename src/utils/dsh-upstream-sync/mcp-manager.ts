import fs from 'node:fs';
import path from 'node:path';
import { MCP_MANAGER_LOCALES, WEB_REMOTE_SPEC_CODE, MCP_MANAGER_REMOTE_SPEC_CODE, MCP_MANAGER_TYPERT_HOST_JS, MCP_MANAGER_TYPERT_REMOTE_CLIENT_JS } from './templates.ts';
import type { UpstreamSyncContext } from './context.ts';

export function applyMcpManager(ctx: UpstreamSyncContext): void {
  const { assetsDir, nmScopeDir, installedDshVersion } = ctx;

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
}
