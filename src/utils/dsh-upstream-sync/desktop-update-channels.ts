import fs from 'node:fs';
import path from 'node:path';
import { INSTALLED_BIN_JS } from './templates.ts';
import type { UpstreamSyncContext } from './context.ts';

export function applyDesktopUpdateChannels(ctx: UpstreamSyncContext): void {
  const { assetsDir, nmScopeDir, installedDshVersion, isDsh030Plus } = ctx;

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
}
