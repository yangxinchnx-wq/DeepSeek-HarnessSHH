import fs from 'node:fs';
import path from 'node:path';
import type { UpstreamSyncContext } from './context.ts';

export function applyPastePlainShortcut(ctx: UpstreamSyncContext): void {
  const { nmScopeDir } = ctx;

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
}
