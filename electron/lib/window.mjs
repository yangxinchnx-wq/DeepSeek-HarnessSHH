import { BrowserWindow, shell } from 'electron';
import { existsSync } from 'node:fs';
import { APP_ICON, APP_URL, OVERLAY_HEIGHT, PRELOAD_PATH } from './config.mjs';
import { overlayForReport, SHELL_THEME_OBSERVER_JS } from './theme-overlay.mjs';
import { SHELL_DRAG_HOOK_JS } from './window-drag.mjs';

export function createWindow({ onClosed } = {}) {
  const win = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1024,
    minHeight: 680,
    title: 'DeepSeek Harness',
    icon: existsSync(APP_ICON) ? APP_ICON : undefined, // whale icon on the taskbar (dev mode)
    backgroundColor: '#151517', // matches dsh dark boot splash
    autoHideMenuBar: true,
    show: false,
    // Frameless: the app's own header (logo row + task tabs) is the title bar.
    titleBarStyle: 'hidden',
    ...(process.platform === 'win32'
      ? { titleBarOverlay: { ...overlayForReport(null), height: OVERLAY_HEIGHT } }
      : {}),
    webPreferences: {
      preload: PRELOAD_PATH, // sandboxed preloads must be CJS
      // Plain browser-like context: the UI already talks to :3000 over HTTP/WS.
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
      backgroundThrottling: false, // keep painting when the shell loses focus
    },
  });

  win.once('ready-to-show', () => win.show());
  // F12 / Ctrl+Shift+I toggle DevTools (no default accelerator exists without a menu).
  win.webContents.on('before-input-event', (event, input) => {
    if (input.type !== 'keyDown') return;
    const isF12 = input.key === 'F12';
    const isCtrlShiftI = (input.control || input.meta) && input.shift && input.key.toLowerCase() === 'i';
    if (isF12 || isCtrlShiftI) {
      event.preventDefault();
      win.webContents.toggleDevTools();
    }
  });
  win.webContents.on('did-finish-load', () => {
    win.webContents
      .executeJavaScript(SHELL_THEME_OBSERVER_JS)
      .then((installed) => console.log(`[electron-shell] theme observer installed: ${installed === true}`))
      .catch((err) => console.warn('[electron-shell] theme observer inject failed:', err?.message));
    win.webContents
      .executeJavaScript(SHELL_DRAG_HOOK_JS)
      .then((installed) => console.log(`[electron-shell] drag hook installed: ${installed === true}`))
      .catch((err) => console.warn('[electron-shell] drag hook inject failed:', err?.message));
  });
  // Anything the UI tries to pop out (target=_blank) opens in the system browser.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('http://') || url.startsWith('https://')) void shell.openExternal(url);
    return { action: 'deny' };
  });
  win.on('closed', () => {
    onClosed?.();
  });

  void win.loadURL(APP_URL);
  return win;
}
