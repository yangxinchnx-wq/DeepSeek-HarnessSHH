import { app, BrowserWindow, dialog, ipcMain, nativeTheme, shell } from 'electron';
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// Port is configurable so the shell can coexist with other apps on :3000 —
// set PORT=<n> when launching; the spawned server inherits the same env.
const APP_PORT = Number(process.env.PORT || 3000);
const APP_URL = `http://127.0.0.1:${APP_PORT}`;
const READY_TIMEOUT_MS = 90_000;
// Height of the app's own title strip (the tab bar): the native min/max/close
// block is drawn centered in this band, right of the tab strip's reserved corner.
// Keep in sync with --dsh-app-tabbar-height in the plugin CSS.
const OVERLAY_HEIGHT = 48;
const __dirname = path.dirname(fileURLToPath(import.meta.url));
// App icon (DeepSeek whale): window/taskbar icon in dev mode. electron-builder
// picks electron/build/icon.ico up automatically for the packaged exe/installer.
const APP_ICON = path.join(__dirname, 'build', 'icon.ico');

// History: GPU-process crashes (exit_code=1) once took down the network
// service and then the whole shell, so hardware acceleration was disabled by
// default and GPU compositing kept behind DSH_ALLOW_GPU=1. On Electron 45 the
// GPU path benchmarked stable on the Intel UHD iGPU, and WARP software
// rendering makes UI switches visibly sluggish, so GPU compositing is now the
// default.
// Opt-out escape hatch: DSH_DISABLE_GPU=1 falls back to software rendering.
if (process.env.DSH_DISABLE_GPU) {
  app.disableHardwareAcceleration();
}
// Dev auto-reload correctness: plugin bundles are served under a revisioned URL
// with `immutable` caching, and the revision may be generated before the freshly
// synced file is visible to the server. With the HTTP cache disabled in dev every
// reload really re-downloads and executes the current bundle (localhost only, so
// the cost is negligible). Packaged builds keep the normal cache.
if (!app.isPackaged) {
  app.commandLine.appendSwitch('disable-http-cache');
}

// Windows' native window-occlusion tracker can stick in "occluded" after
// focus/coverage changes and then throttle painting forever: the window keeps
// showing a stale frame while the DOM, clicks and state all keep working
// underneath (clicks look dead, mid-drag tab ghosts linger as "overlays").
// Stop Chromium from calculating native occlusion and from throttling this
// window in the background so the shell always paints what it renders.
// Escape hatch: DSH_KEEP_WIN_OCCLUSION=1 keeps the feature enabled (diagnostics).
if (!process.env.DSH_KEEP_WIN_OCCLUSION) {
  app.commandLine.appendSwitch("disable-features", "CalculateNativeWinOcclusion");
}

function resolveServerRoot() {
  // Dev: the shell lives in the project root, so does the server tree.
  // Packaged: electron-builder puts the server tree under resources/server
  // (see electron-builder.yml extraResources), outside the asar.
  // NOTE: app.isPackaged is not always reliable when launched from the dev
  // Electron binary via a wrapper (it can be true even though app.getAppPath()
  // points at the real project dir), which made every launch spawn against a
  // non-existent resources/server path (ENOENT) and pop Electron error dialogs.
  // Pick the first candidate that actually contains the server entrypoints.
  const candidates = [];
  if (!app.isPackaged) candidates.push(app.getAppPath());
  candidates.push(app.getAppPath(), path.resolve(__dirname, '..'), process.cwd());
  if (app.isPackaged) candidates.push(path.join(process.resourcesPath, 'server'));
  for (const root of candidates) {
    try {
      if (
        root &&
        existsSync(path.join(root, 'server.ts')) &&
        existsSync(path.join(root, 'node_modules', 'tsx', 'dist', 'cli.mjs'))
      ) {
        return root;
      }
    } catch {
      // ignore unusable candidate
    }
  }
  if (!app.isPackaged) return app.getAppPath();
  return path.join(process.resourcesPath, 'server');
}

// Server host: prefer the system Node (its ABI matches the natively compiled
// modules in node_modules — node-pty, koffi). Fall back to Electron's built-in
// Node (ELECTRON_RUN_AS_NODE=1) when no system Node is on PATH, e.g. packaged.
function startServerProcess(nodeExe, extraEnv) {
  const root = resolveServerRoot();
  const child = spawn(nodeExe, [path.join(root, 'node_modules', 'tsx', 'dist', 'cli.mjs'), path.join(root, 'server.ts')], {
    cwd: root,
    env: { ...process.env, ...extraEnv },
    stdio: ['ignore', 'pipe', 'pipe'],
    windowsHide: true,
  });

  const tail = [];
  const collect = (chunk) => {
    const text = chunk.toString();
    if (tail.push(text) > 80) tail.shift();
    serverLogTail = tail.join('');
    process.stdout.write(text); // surface server logs in the terminal that launched the shell
  };
  child.stdout.on('data', collect);
  child.stderr.on('data', collect);
  child.on('exit', (code) => {
    if (serverChild === child) serverChild = null;
    if (code !== 0 && code !== null) {
      console.error(`[electron-shell] server exited with code ${code}`);
    }
  });

  return child;
}

function spawnServer() {
  const child = startServerProcess(process.platform === 'win32' ? 'node.exe' : 'node', {});
  child.on('error', (err) => {
    if (serverChild === child) serverChild = null;
    if (err?.code === 'ENOENT' && !fallbackTried) {
      // No system Node on PATH — retry with Electron's embedded Node runtime.
      fallbackTried = true;
      console.warn('[electron-shell] system node not found, falling back to Electron runtime');
      const fallback = startServerProcess(process.execPath, { ELECTRON_RUN_AS_NODE: '1' });
      // Without an error listener a failed fallback spawn throws an uncaught
      // exception in the main process and Electron pops an "Error" dialog.
      fallback.on('error', (fallbackErr) => {
        if (serverChild === fallback) serverChild = null;
        console.error('[electron-shell] fallback server spawn failed:', fallbackErr?.message || fallbackErr);
      });
      serverChild = fallback;
      void waitForServerAndShow(); // re-arm readiness for the fallback process
    } else {
      console.error('[electron-shell] failed to spawn server:', err);
    }
  });

  serverChild = child;
  return child;
}

function killServerTree() {
  const child = serverChild;
  if (!child || child.killed) return;
  serverChild = null;
  if (process.platform === 'win32') {
    // dsh spawns its own children (web UI, sandbox shells) — kill the whole tree
    spawn('taskkill', ['/pid', String(child.pid), '/T', '/F'], { windowsHide: true })
      .on('error', () => child.kill());
  } else {
    try {
      process.kill(-child.pid, 'SIGTERM'); // kill the process group
    } catch {
      child.kill('SIGTERM');
    }
  }
}

function waitForServer(timeoutMs) {
  const startedAt = Date.now();
  return new Promise((resolve, reject) => {
    const probe = () => {
      const req = http.get(APP_URL, (res) => {
        let body = '';
        res.setEncoding('utf8');
        res.on('data', (chunk) => {
          if (body.length < 6000) body += chunk;
        });
        res.on('end', () => {
          // Express listening on :3000 is not enough: until the dsh web child
          // prints its launch token the proxy can answer with a bare
          // "unauthorized" or a proxy-error page. Only treat a real HTML app
          // shell as ready so the first window load never lands on those pages.
          const looksLikeApp = res.statusCode === 200 && body.length > 1500 && /<html|<!doctype html/i.test(body);
          if (looksLikeApp) {
            resolve(res.statusCode || 200);
          } else if (Date.now() - startedAt > timeoutMs) {
            reject(new Error(`server did not become ready within ${timeoutMs / 1000}s at ${APP_URL}`));
          } else {
            setTimeout(probe, 500);
          }
        });
      });
      req.on('error', () => {
        if (Date.now() - startedAt > timeoutMs) {
          reject(new Error(`server did not become ready within ${timeoutMs / 1000}s at ${APP_URL}`));
        } else {
          setTimeout(probe, 500);
        }
      });
    };
    probe();
  });
}

// The Express proxy on :3000 answers as soon as it listens, but the dsh web UI
// on :3080 is spawned asynchronously and can take several more seconds. Loading
// the window before :3080 accepts connections shows the proxy's
// "deepseek harness proxy error: connect ECONNREFUSED 127.0.0.1:3080" page.
function waitForDshWeb(port, timeoutMs) {
  const startedAt = Date.now();
  return new Promise((resolve, reject) => {
    const probe = () => {
      const socket = net.connect({ host: '127.0.0.1', port });
      socket.setTimeout(1500);
      socket.once('connect', () => {
        socket.destroy();
        resolve(true);
      });
      const retry = () => {
        socket.destroy();
        if (Date.now() - startedAt > timeoutMs) {
          reject(new Error(`dsh web did not become ready within ${timeoutMs / 1000}s at 127.0.0.1:${port}`));
        } else {
          setTimeout(probe, 400);
        }
      };
      socket.once('error', retry);
      socket.once('timeout', retry);
    };
    probe();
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
      `${err instanceof Error ? err.message : String(err)}\n\nServer log tail:\n${serverLogTail || '(no output captured)'}`,
    );
    app.quit();
    return;
  }
  if (bootFailed) return;
  if (!mainWindow) mainWindow = createWindow();
}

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

function overlayForReport(report) {
  const themeId = report?.themeId || '';
  // Transparent caption: the three native window buttons must NOT paint an opaque
  // color block over the page (they sat on top of the tab strip / header actions
  // and read as three solid squares). Only the glyph color follows the theme.
  const symbolColor =
    themeId === 'preset-2'
      ? '#2B2D38'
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
  const knownTheme = themeId === 'preset-2';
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
const SHELL_THEME_OBSERVER_JS = `(() => {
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

// Mirrors Chromium's app-region hit-test in the page: on left mousedown, walk
// up from the target; the first element carrying app-region decides. Interactive
// targets (buttons/inputs) are excluded even when their no-drag CSS is missing,
// so clicks keep working everywhere. dblclick over a drag region toggles maximize.
const SHELL_DRAG_HOOK_JS = `(() => {
  if (window.__dshShellDragHook) return true;
  window.__dshShellDragHook = true;
  const shell = () => window.dshDesktopShell;
  let dragActive = false;
  let lastScreenX = 0;
  let lastScreenY = 0;
  let rafId = 0;
  // One IPC per animation frame: window moves are paced by the compositor
  // instead of a polling timer, which removes the stepped/jerky motion.
  const pump = () => {
    rafId = 0;
    if (!dragActive) return;
    shell() && shell().dragMove(lastScreenX, lastScreenY);
  };
  const region = (el) => {
    try { const cs = getComputedStyle(el); return cs.webkitAppRegion || cs.appRegion || 'none'; }
    catch { return 'none'; }
  };
  const isInteractive = (el) => !!(el.closest && el.closest(
    'button,input,textarea,select,a,[role="button"],[role="combobox"],[role="textbox"],[role="menu"],[role="menuitem"],[contenteditable="true"],[contenteditable=""]'
  ));
  window.addEventListener('mousedown', (e) => {
    if (e.button !== 0 || e.defaultPrevented) return;
    if (isInteractive(e.target)) return;
    let el = e.target;
    while (el && el.nodeType === 1) {
      const r = region(el);
      if (r === 'no-drag') return;
      if (r === 'drag') {
        e.preventDefault();
        dragActive = true;
        lastScreenX = e.screenX;
        lastScreenY = e.screenY;
        shell() && shell().startWindowDrag(lastScreenX, lastScreenY);
        return;
      }
      el = el.parentElement;
    }
  }, true);
  // Chromium keeps sending this document mouse events after mousedown (implicit
  // capture), so mousemove/mouseup land here even when the cursor leaves the
  // window. mousemove is coalesced to one send per animation frame (pump).
  window.addEventListener('mousemove', (e) => {
    if (!dragActive) return;
    lastScreenX = e.screenX;
    lastScreenY = e.screenY;
    if (!rafId) rafId = requestAnimationFrame(pump);
  }, true);
  window.addEventListener('mouseup', (e) => {
    if (e.button !== 0) return;
    if (dragActive) {
      dragActive = false;
      if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
    }
    shell() && shell().dragEnd();
  }, true);
  window.addEventListener('dblclick', (e) => {
    if (e.button !== 0) return;
    if (isInteractive(e.target)) return;
    let el = e.target;
    while (el && el.nodeType === 1) {
      const r = region(el);
      if (r === 'no-drag') return;
      if (r === 'drag') {
        e.preventDefault();
        window.dshDesktopShell && window.dshDesktopShell.toggleMaximize();
        return;
      }
      el = el.parentElement;
    }
  }, true);
  return true;
})()`;

ipcMain.on('dsh-shell:theme', (event, report) => {
  applyOverlay(BrowserWindow.fromWebContents(event.sender), report);
});

// --- Manual window-drag, event-driven (all platforms, no native hit-test) ----
// Chromium's WM_NCHITTEST barely honours the CSS app-region drag regions on
// Electron 45 here (regions render — ELECTRON_DEBUG_DRAGGABLE_REGIONS paints
// them — but hit-testing returns HTCAPTION only in scattered patches), and
// every programmatic move-loop trigger (WM_SYSCOMMAND/SC_MOVE, WM_NCLBUTTONDOWN
// via SendMessage/PostMessage) is swallowed by the frame's custom WndProc. So
// drag the window the boring way: the renderer reports e.screenX/screenY on
// mousedown and once per animation frame during the drag (mousemove is
// coalesced by rAF in the injected hook), and we just apply setPosition.
// Compositor-paced moves replaced the old 15ms polling timer that made the
// window visibly stutter. A safety timeout guards against a lost mouseup.
const DRAG_SAFETY_TIMEOUT_MS = 20_000;
let dragState = null; // { win, offX, offY, safety }

function stopWindowDrag() {
  if (!dragState) return;
  if (dragState.safety) clearTimeout(dragState.safety);
  dragState = null;
}

ipcMain.on('dsh-shell:drag-start', (event, sx, sy) => {
  stopWindowDrag();
  if (!Number.isFinite(sx) || !Number.isFinite(sy)) return;
  const win = BrowserWindow.fromWebContents(event.sender);
  if (!win || win.isDestroyed() || win.isMinimized() || win.isMaximized()) return;
  const [wx, wy] = win.getPosition();
  dragState = {
    win,
    offX: sx - wx,
    offY: sy - wy,
    safety: setTimeout(stopWindowDrag, DRAG_SAFETY_TIMEOUT_MS),
  };
});

ipcMain.on('dsh-shell:drag-move', (_event, sx, sy) => {
  const st = dragState;
  if (!st || !Number.isFinite(sx) || !Number.isFinite(sy)) return;
  if (st.win.isDestroyed()) { stopWindowDrag(); return; }
  st.win.setPosition(Math.round(sx - st.offX), Math.round(sy - st.offY));
});

ipcMain.on('dsh-shell:drag-end', () => {
  stopWindowDrag();
});

ipcMain.on('dsh-shell:toggle-maximize', (event) => {
  const win = BrowserWindow.fromWebContents(event.sender);
  if (!win || win.isDestroyed()) return;
  if (win.isMaximized()) win.unmaximize();
  else win.maximize();
});

function createWindow() {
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
      preload: path.join(__dirname, 'preload.cjs'), // sandboxed preloads must be CJS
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
    mainWindow = null;
  });

  void win.loadURL(APP_URL);
  return win;
}

let serverChild = null;
let serverLogTail = '';
let mainWindow = null;
let fallbackTried = false;
let bootFailed = false;

// Dev auto-reload: `npm run dev:watch` re-runs the client boot sync whenever the
// plugin/patch sources change and then POSTs to this loopback endpoint. No stamp
// files / mtime polling — the watcher pushes, the shell reloads. Packaged builds
// never open the port.
const DEV_RELOAD_PORT = 47821;
function reloadForDevSync() {
  const win = mainWindow;
  if (!win || win.isDestroyed()) return;
  console.log('[electron-shell] dev sync received — reloading window');
  // Plugin bundles are served under a revisioned URL with `immutable` caching and
  // the revision may be computed before the freshly synced file is visible, so a
  // plain reload can still execute the previous bundle. Drop the HTTP cache first
  // (dev only) so every auto-reload really evaluates the new code.
  win.webContents.session
    .clearCache()
    .catch(() => {})
    .finally(() => {
      if (!win.isDestroyed()) win.webContents.reloadIgnoringCache();
    });
}
if (!app.isPackaged) {
  const devReloadServer = http.createServer((req, res) => {
    if (req.method === 'POST' && req.url === '/reload') {
      res.writeHead(202, { 'content-type': 'text/plain' }).end('reloading');
      reloadForDevSync();
      return;
    }
    res.writeHead(404).end();
  });
  devReloadServer.on('error', (err) => {
    console.warn(`[electron-shell] dev reload endpoint unavailable: ${err?.message}`);
  });
  devReloadServer.listen(DEV_RELOAD_PORT, '127.0.0.1', () => {
    console.log(`[electron-shell] dev reload endpoint: http://127.0.0.1:${DEV_RELOAD_PORT}/reload`);
  });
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
      createWindow();
    }
  });

  app.whenReady().then(() => {
    spawnServer();
    void waitForServerAndShow();
  });

  // Default (non-preset) theme follows the OS scheme — refresh the overlay on flips.
  nativeTheme.on('updated', () => {
    if (mainWindow && !lastThemeReport?.themeId) applyOverlay(mainWindow, lastThemeReport);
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
