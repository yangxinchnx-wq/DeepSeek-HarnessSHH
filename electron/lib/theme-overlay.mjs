import { BrowserWindow, ipcMain, nativeTheme } from 'electron';
import { OVERLAY_HEIGHT } from './config.mjs';

// --- Theme-following window-controls overlay (Windows) ---------------------
// The web header strip (.wSkVaW_header + .hHd-Xa_logoRow, both carrying
// data-window-drag) becomes the drag region; the native buttons overlay on the
// right and are recolored from the page's reported theme.

function cssColorToHex(color, fallback) {
  const m = /rgba?\(\s*(\d+)[,\s]+(\d+)[,\s]+(\d+)(?:[,\s/]+([\d.]+))?\)/.exec(color || '');
  if (!m) return fallback;
  if (m[4] !== undefined && Number(m[4]) < 0.5) return fallback;
  const [r, g, b] = [m[1], m[2], m[3]].map((v) => Number(v).toString(16).padStart(2, '0'));
  return `#${r}${g}${b}`;
}

export function overlayForReport(report) {
  const themeId = report?.themeId || '';
  // Transparent caption: the three native window buttons must NOT paint an opaque
  // color block over the page (they sat on top of the tab strip / header actions
  // and read as three solid squares). Only the glyph color follows the theme.
  const symbolColor =
    themeId === 'preset-2'
      ? '#2B2D38'
      : themeId === 'preset-4'
        ? '#111111'
        : nativeTheme.shouldUseDarkColors
          ? '#f8fafc'
          : '#1a1a1a';
  return { color: '#00000000', symbolColor };
}

let lastThemeReport = null;

function applyOverlay(win, report) {
  lastThemeReport = report || null;
  if (process.platform !== 'win32' || typeof win?.setTitleBarOverlay !== 'function' || win.isDestroyed()) return;
  // FIX 2: the caption is transparent by design (see overlayForReport), so the page
  // shows straight through the window buttons. Only the symbol color follows the
  // active theme; no tint compositing and no caption strip are needed any more.
  const themeId = report?.themeId || '';
  const knownTheme = themeId === 'preset-2' || themeId === 'preset-4';
  const base = overlayForReport(report);
  const symbolColor = knownTheme ? base.symbolColor : (report?.fg ? cssColorToHex(report.fg, base.symbolColor) : base.symbolColor);
  try {
    // `height` MUST be passed on every update: omitting it makes Electron fall back
    // to the platform default caption height (32px), which re-centers the native
    // min/max/close block 4px higher than the app's 40px tab strip — the row then
    // reads as vertically misaligned with the tabs / 新会话.
    win.setTitleBarOverlay({ ...base, color: '#00000000', symbolColor, height: OVERLAY_HEIGHT });
    console.log(`[electron-shell] overlay: transparent / ${symbolColor} (theme=${themeId || 'default'}, h=${OVERLAY_HEIGHT})`);
  } catch (err) {
    console.warn('[electron-shell] setTitleBarOverlay failed:', err?.message);
  }
  // Remove the legacy opaque caption strip if an older build created one.
  if (!win.isDestroyed()) {
    win.webContents.executeJavaScript(
      `(() => { var el = document.getElementById('dsh-titlebar-fill'); if (el && el.parentNode) el.parentNode.removeChild(el); })()`
    ).catch(() => {});
  }
}

// Installed into the page after every load. Reports theme attribute changes
// (preset switches, light-pull flips) with the body's actual computed colors,
// and watches portalled mask layers (settings dialog, sidebar drawer, other
// full-viewport overlays): while one is visible the whole page — including the
// 52px caption strip — dims under it, so each report carries captionTint (the
// caption color composited under that dim). The shell recolors the native WCO
// corner with it, keeping the min/max/close block in lockstep with the page;
// otherwise the opaque corner stays bright over the dim and reads as three
// color squares.
export const SHELL_THEME_OBSERVER_JS = `(() => {
  const parseColor = (s) => {
    s = (s || '').trim();
    if (s.charAt(0) === '#') {
      const h = s.slice(1);
      if (h.length === 6) {
        return { r: parseInt(h.slice(0, 2), 16), g: parseInt(h.slice(2, 4), 16), b: parseInt(h.slice(4, 6), 16), a: 1 };
      }
      if (h.length === 3) {
        return { r: parseInt(h[0] + h[0], 16), g: parseInt(h[1] + h[1], 16), b: parseInt(h[2] + h[2], 16), a: 1 };
      }
      return null;
    }
    const m = /rgba?\\(\\s*([\\d.]+)[,\\s]+([\\d.]+)[,\\s]+([\\d.]+)(?:[,/\\s]+([\\d.]+))?\\)/.exec(s);
    return m ? { r: +m[1], g: +m[2], b: +m[3], a: m[4] === undefined ? 1 : +m[4] } : null;
  };
  const toHex = (r, g, b) => '#' + [r, g, b]
    .map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0'))
    .join('');
  // A portalled dim layer: a direct body child (portal root) or one of its
  // direct children that is fixed/absolute, starts at the very top, covers ~the
  // whole viewport and carries a non-transparent background. Settings masks,
  // the sidebar drawer mask and full-screen pickers all match; popovers, menus
  // and tooltips are far smaller and get skipped.
  const maskColor = () => {
    const kids = document.body ? document.body.children : [];
    for (const root of kids) {
      if (!(root instanceof HTMLElement) || root.id === 'root') continue;
      for (const el of [root, ...root.children]) {
        if (!(el instanceof HTMLElement)) continue;
        const cs = getComputedStyle(el);
        if (cs.position !== 'fixed' && cs.position !== 'absolute') continue;
        const rect = el.getBoundingClientRect();
        if (rect.top > 8 || rect.width < window.innerWidth * 0.9 || rect.height < window.innerHeight * 0.9) continue;
        const c = parseColor(cs.backgroundColor);
        if (c && c.a > 0.01) return c;
      }
    }
    return null;
  };
  const captionTint = () => {
    const mask = maskColor();
    if (!mask) return null;
    const fill = document.getElementById('dsh-titlebar-fill');
    const base = fill ? parseColor(getComputedStyle(fill).getPropertyValue('--dsh-caption-color')) : null;
    if (!base) return null;
    const a = Math.min(1, mask.a);
    return toHex(base.r * (1 - a) + mask.r * a, base.g * (1 - a) + mask.g * a, base.b * (1 - a) + mask.b * a);
  };
  let lastPayload = '';
  const send = () => {
    try {
      const b = document.body;
      if (!b) return;
      const cs = getComputedStyle(b);
      const payload = {
        themeId: b.getAttribute('data-dsh-theme-id') || '',
        bg: cs.backgroundColor,
        fg: cs.color,
        captionTint: captionTint(),
      };
      const serialized = JSON.stringify(payload);
      if (serialized === lastPayload) return;
      lastPayload = serialized;
      window.dshDesktopShell && window.dshDesktopShell.reportTheme(payload);
    } catch {}
  };
  if (window.__dshShellThemeObserver) { send(); return true; }
  window.__dshShellThemeObserver = true;
  window.__dshShellResend = () => requestAnimationFrame(send);
  document.body && document.body.setAttribute('data-dsh-desktop', '1');
  // Portalled overlays keep ${OVERLAY_HEIGHT + 20}px of clearance
  // (--dsh-frame-overlay-top, the AppFrame.module.css "clearance + 20px"
  // formula) so dialog panels never slide under the native min/max/close
  // block. Modal masks intentionally still start at y=0: the caption strip
  // dims together with the page (upstream browser behaviour — no bright/dark
  // seam at the strip edge), and captionTint above keeps the native corner
  // color in sync with that dim.
  document.documentElement.style.setProperty('--dsh-frame-overlay-top', '${OVERLAY_HEIGHT + 20}px');
  new MutationObserver(send).observe(document.body, {
    attributes: true,
    attributeFilter: ['data-dsh-theme-id'],
  });
  new MutationObserver(() => requestAnimationFrame(send)).observe(document.body, { childList: true });
  send();
  return true;
})()`;

export function registerThemeOverlayIpc() {
  ipcMain.on('dsh-shell:theme', (event, report) => {
    applyOverlay(BrowserWindow.fromWebContents(event.sender), report);
  });
}

// Default (non-preset) theme follows the OS scheme — refresh the overlay on flips.
export function reapplyOverlay(win) {
  if (win && !lastThemeReport?.themeId) applyOverlay(win, lastThemeReport);
}
