import { app, dialog, nativeTheme } from 'electron';
import { applyAppPolicies } from './lib/app-policies.mjs';
import { READY_TIMEOUT_MS } from './lib/config.mjs';
import { startDevReloadEndpoint } from './lib/dev-reload.mjs';
import { getServerLogTail, killServerTree, spawnServer } from './lib/server-process.mjs';
import { waitForDshWeb, waitForServer } from './lib/server-readiness.mjs';
import { registerThemeOverlayIpc, reapplyOverlay } from './lib/theme-overlay.mjs';
import { registerDesktopUpdateIpc } from './lib/updater.mjs';
import { createWindow } from './lib/window.mjs';
import { registerWindowDragIpc } from './lib/window-drag.mjs';

// 启动策略必须先于 app.whenReady() 生效。
applyAppPolicies(app);

// 渲染进程 → 外壳的 IPC 桥：跟随主题的原生窗口按钮配色 + 手动拖拽/最大化。
registerThemeOverlayIpc();
registerWindowDragIpc();
// 桌面自动更新桥（window.dshDesktop carrier）：feed 未配置时自动降级为不暴露。
registerDesktopUpdateIpc({ getWindow: () => mainWindow });

let mainWindow = null;
let bootFailed = false;

function createMainWindow() {
  return createWindow({
    onClosed: () => {
      mainWindow = null;
    },
  });
}

async function waitForServerAndShow() {
  try {
    await waitForServer(READY_TIMEOUT_MS);
    await waitForDshWeb(3080, READY_TIMEOUT_MS);
  } catch (err) {
    if (bootFailed) return;
    bootFailed = true;
    dialog.showErrorBox(
      'DeepSeek Harness failed to start',
      `${err instanceof Error ? err.message : String(err)}\n\nServer log tail:\n${getServerLogTail() || '(no output captured)'}`,
    );
    app.quit();
    return;
  }
  if (bootFailed) return;
  if (!mainWindow) mainWindow = createMainWindow();
}

// Dev auto-reload: `npm run dev:watch` POSTs to this loopback endpoint. Packaged
// builds never open the port.
if (!app.isPackaged) {
  startDevReloadEndpoint(() => mainWindow);
}

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    } else {
      createMainWindow();
    }
  });

  app.whenReady().then(() => {
    spawnServer({ onFallbackReady: () => waitForServerAndShow() });
    void waitForServerAndShow();
  });

  // Default (non-preset) theme follows the OS scheme — refresh the overlay on flips.
  nativeTheme.on('updated', () => {
    if (mainWindow) reapplyOverlay(mainWindow);
  });

  app.on('before-quit', () => {
    console.log('[electron-shell] quitting (before-quit)');
    killServerTree();
  });

  app.on('window-all-closed', () => {
    // No macOS convention here: the shell owns the server lifecycle, so quit.
    console.log('[electron-shell] all windows closed');
    app.quit();
  });

  app.on('quit', () => {
    killServerTree();
  });
}
