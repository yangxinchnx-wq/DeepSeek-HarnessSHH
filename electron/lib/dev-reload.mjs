import http from 'node:http';

// Dev auto-reload: `npm run dev:watch` re-runs the client boot sync whenever the
// plugin/patch sources change and then POSTs to this loopback endpoint. No stamp
// files / mtime polling — the watcher pushes, the shell reloads. Packaged builds
// never open the port.
export const DEV_RELOAD_PORT = 47821;

export function reloadForDevSync(win) {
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

export function startDevReloadEndpoint(getWindow) {
  const devReloadServer = http.createServer((req, res) => {
    if (req.method === 'POST' && req.url === '/reload') {
      res.writeHead(202, { 'content-type': 'text/plain' }).end('reloading');
      reloadForDevSync(getWindow());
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
  return devReloadServer;
}
