// Sandboxed preload scripts must be CommonJS. Only the bridge surfaces are
// exposed:
//  1. window.dshDesktopShell — the page reports its active theme (attributes +
//     computed colors) so the shell can recolor the Windows window-controls
//     overlay, and drives the manual window-drag loop / maximize toggle for
//     the custom title bar.
//  2. window.dshDesktop — the upstream desktop carrier (protocolVersion 1)
//     with the `updates` bridge, exposed only when a self-hosted update feed
//     is configured. The web app's settings UI checks
//     `carrier.protocolVersion === 1 ? carrier.updates : undefined` and lights
//     up its update indicator / toasts / channel row accordingly.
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

// Update carrier: the capability probe is synchronous because the page checks
// globalThis.dshDesktop during module evaluation — it must exist by then.
let updateCapability = { updates: false, channels: false };
try {
  updateCapability = ipcRenderer.sendSync('dsh-desktop:update-capability');
} catch {
  updateCapability = { updates: false, channels: false };
}

if (updateCapability.updates) {
  const updateSubscribers = new Set();
  const channelSubscribers = new Set();
  ipcRenderer.on('dsh-desktop:update-presentation', (_event, presentation) => {
    for (const cb of [...updateSubscribers]) {
      try { cb(presentation); } catch { /* page listener errors stay local */ }
    }
  });
  ipcRenderer.on('dsh-desktop:channel-state', (_event, state) => {
    for (const cb of [...channelSubscribers]) {
      try { cb(state); } catch { /* page listener errors stay local */ }
    }
  });

  const channels = updateCapability.channels
    ? {
        subscribe: (cb) => { channelSubscribers.add(cb); return () => { channelSubscribers.delete(cb); }; },
        get: () => ipcRenderer.invoke('dsh-desktop:channel-get'),
        set: (channel) => ipcRenderer.invoke('dsh-desktop:channel-set', channel),
        unlockNightly: () => ipcRenderer.invoke('dsh-desktop:channel-unlock-nightly'),
      }
    : undefined;

  contextBridge.exposeInMainWorld('dshDesktop', {
    protocolVersion: 1,
    updates: {
      // Subscribe-only push of presentation snapshots; initial state comes
      // from status() (the page dedupes via its `received` flag).
      subscribe: (cb) => { updateSubscribers.add(cb); return () => { updateSubscribers.delete(cb); }; },
      status: () => ipcRenderer.invoke('dsh-desktop:update-status'),
      open: () => ipcRenderer.invoke('dsh-desktop:update-open'),
      channels,
    },
  });
}
