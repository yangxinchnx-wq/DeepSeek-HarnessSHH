import fs from 'node:fs';
import path from 'node:path';
import { applyClientRuntimeResiliencePatches } from './dsh-upstream-sync/client-runtime-resilience.ts';
import type { UpstreamSyncContext } from './dsh-upstream-sync/context.ts';
import { applyDesktopUpdateChannels } from './dsh-upstream-sync/desktop-update-channels.ts';
import { buildHarnessClientPlugin } from './dsh-upstream-sync/harness-client-plugin.ts';
import { applyInspectorSnapshot } from './dsh-upstream-sync/inspector-snapshot.ts';
import { applyMcpManager } from './dsh-upstream-sync/mcp-manager.ts';
import { applyOpenInAppMenu } from './dsh-upstream-sync/open-in-app-menu.ts';
import { applyPastePlainShortcut } from './dsh-upstream-sync/paste-plain-shortcut.ts';
import { applyPromptRetry } from './dsh-upstream-sync/prompt-retry.ts';
import { applyPurgeCommunityBundle } from './dsh-upstream-sync/purge-community-bundle.ts';
import { applySessionStatsPills } from './dsh-upstream-sync/session-stats-pills.ts';
import { applyStaleComboFallback } from './dsh-upstream-sync/stale-combo-fallback.ts';
import { applySubagentCatalog } from './dsh-upstream-sync/subagent-catalog.ts';
import { applySuperagentBundle } from './dsh-upstream-sync/superagent-bundle.ts';
import { applyThemePickerPresets } from './dsh-upstream-sync/theme-picker-presets.ts';
import { applyWebSearchSplit } from './dsh-upstream-sync/web-search-split.ts';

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

  const ctx: UpstreamSyncContext = {
    rootDir,
    assetsDir,
    nmScopeDir,
    installedDshVersion,
    isDsh030Plus,
  };

  // 各节补丁按原顺序执行；实现在 src/utils/dsh-upstream-sync/*.ts，可逐节摘除。
  applyWebSearchSplit(ctx); // 1. Web Search & Fetch Settings Split (#7565)
  applySessionStatsPills(ctx); // 1b. Session-stats pills hover reading
  applyThemePickerPresets(ctx); // 1c. Luminex presets in stock theme picker
  applyMcpManager(ctx); // 2. MCP Manager Core (#3372)
  applyDesktopUpdateChannels(ctx); // 3. Desktop Update Channels (#7495) & CLI short-path fix (#7709)
  applyPromptRetry(ctx); // 4. Web Prompt Retry Deduplication (#7853)
  applyOpenInAppMenu(ctx); // 5. Move Open in App into Session Menu (#7569)
  applyPastePlainShortcut(ctx); // 6. Paste Plain Text Shortcut (#7787)
  applySubagentCatalog(ctx); // 7. Subagent Catalog Names (#7697) & Fork Title Suffixes (#7472)
  applyInspectorSnapshot(ctx); // 8. Cordis Inspector Snapshot Budget (#7425)
  applySuperagentBundle(ctx); // 10. dsh-superagent Bundle Integration
  applyStaleComboFallback(ctx); // 11. Stale Combo Revision Fallback in dsh-client-modules
  applyPurgeCommunityBundle(ctx); // 12. dsh-purge-community Bundle Integration

  // 12f. Client Runtime Resilience Guards for 0.2.2-rc.3 Minified Bundles
  applyClientRuntimeResiliencePatches(nmScopeDir);

  // 13. dsh-harness-community official client plugin.
  buildHarnessClientPlugin(rootDir, nmScopeDir);
}
