// 启动期策略（GPU / HTTP 缓存 / Windows 遮挡节流），必须在 app.whenReady() 之前调用。
export function applyAppPolicies(app) {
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
}
