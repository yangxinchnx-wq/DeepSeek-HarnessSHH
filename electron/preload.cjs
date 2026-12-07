// Sandboxed preload scripts must be CommonJS. Only the bridge surface is
// exposed: the page reports its active theme (attributes + computed colors)
// so the shell can recolor the Windows window-controls overlay, and drives
// the manual window-drag loop / maximize toggle for the custom title bar.
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('dshDesktopShell', {
  reportTheme: (info) => ipcRenderer.send('dsh-shell:theme', info),
  // Chromium's CSS app-region hit-testing is unreliable on Electron 45, so the
  // page calls startWindowDrag on mousedown over a drag region, then feeds
  // screen coordinates once per animation frame via dragMove until dragEnd()
  // reports mouseup. Moves are thus paced by the compositor, not a timer.
  startWindowDrag: (sx, sy) => ipcRenderer.send('dsh-shell:drag-start', sx, sy),
  dragMove: (sx, sy) => ipcRenderer.send('dsh-shell:drag-move', sx, sy),
  dragEnd: () => ipcRenderer.send('dsh-shell:drag-end'),
  toggleMaximize: () => ipcRenderer.send('dsh-shell:toggle-maximize'),
});
