import fs from 'node:fs';
import path from 'node:path';
import type { UpstreamSyncContext } from './context.ts';

export function applySuperagentBundle(ctx: UpstreamSyncContext): void {
  const { nmScopeDir, rootDir } = ctx;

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
}
