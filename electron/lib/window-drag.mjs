import { BrowserWindow, ipcMain } from 'electron';

// Mirrors Chromium's app-region hit-test in the page: on left mousedown, walk
// up from the target; the first element carrying app-region decides. Interactive
// targets (buttons/inputs) are excluded even when their no-drag CSS is missing,
// so clicks keep working everywhere. dblclick over a drag region toggles maximize.
export const SHELL_DRAG_HOOK_JS = `(() => {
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

export function registerWindowDragIpc() {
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
}
