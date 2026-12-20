import path from 'node:path';
import { fileURLToPath } from 'node:url';

// electron/lib → electron/（与拆分前 main.mjs 的 __dirname 指向同一目录）。
const LIB_DIR = path.dirname(fileURLToPath(import.meta.url));
export const ELECTRON_DIR = path.resolve(LIB_DIR, '..');

// Port is configurable so the shell can coexist with other apps on :3000 —
// set PORT=<n> when launching; the spawned server inherits the same env.
export const APP_PORT = Number(process.env.PORT || 3000);
export const APP_URL = `http://127.0.0.1:${APP_PORT}`;
export const READY_TIMEOUT_MS = 90_000;
// Height of the app's own title strip (the tab bar): the native min/max/close
// block is drawn centered in this band, right of the tab strip's reserved corner.
// Keep in sync with --dsh-app-tabbar-height in the plugin CSS.
export const OVERLAY_HEIGHT = 48;
// App icon (DeepSeek whale): window/taskbar icon in dev mode. electron-builder
// picks electron/build/icon.ico up automatically for the packaged exe/installer.
export const APP_ICON = path.join(ELECTRON_DIR, 'build', 'icon.ico');
// Sandboxed preload scripts must be CommonJS.
export const PRELOAD_PATH = path.join(ELECTRON_DIR, 'preload.cjs');
