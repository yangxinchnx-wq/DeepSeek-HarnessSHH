// Electron renderer benchmark for the running app at http://127.0.0.1:3000.
// Switches: BENCH_GPU=1 keeps GPU compositing on; otherwise software rendering
// (mirrors electron/main.mjs default-off / DSH_DISABLE_GPU opt-out).
// Method notes (all three fix measurement bugs from the 2026-11-27 run):
//  1. show:true — a hidden/minimized window gets rAF throttled to ~1fps even
//     with backgroundThrottling:false, which poisoned every timing (the old
//     8.4s "switch" was 8 rAF ticks at 1Hz, not work).
//  2. switch acknowledgement = session-row class change (the old condition —
//     conversation text changing — never fired on low-content sessions and
//     measured the 6s waitFor timeout instead of the switch).
//  3. process.exit(0) after output — app.quit() hangs on Electron 45 teardown.
// Stage progress goes to stderr so a hang is localizable.
import { app, BrowserWindow } from 'electron';

const URL = process.env.BENCH_URL || 'http://127.0.0.1:3000';
const GPU = process.env.BENCH_GPU === '1';
if (!GPU) app.disableHardwareAcceleration();
app.commandLine.appendSwitch('disable-features', 'CalculateNativeWinOcclusion');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const med = (a) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : NaN; };

const HELPERS = `
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const med = (a) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : NaN; };
  const raf = () => new Promise((r) => requestAnimationFrame(r));
  const doubleRaf = async () => { await raf(); await raf(); };
  const visible = (el) => { if (!el) return false; const r = el.getBoundingClientRect(); const cs = getComputedStyle(el); return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none'; };
  const waitFor = async (fn, timeout = 8000) => { const t0 = performance.now(); while (performance.now() - t0 < timeout) { const v = fn(); if (v) return v; await raf(); } return null; };
  const bfSurvey = () => { const all = document.getElementsByTagName('*'); const list = []; for (const el of all) { const cs = getComputedStyle(el); if (cs.backdropFilter && cs.backdropFilter !== 'none' && visible(el)) { const r = el.getBoundingClientRect(); list.push({ cls: String(el.className).slice(0, 40), v: cs.backdropFilter.slice(0, 30), area: Math.round(r.width * r.height) }); } } const vw = innerWidth * innerHeight; return { count: list.length, areaOverViewport: Math.round(list.reduce((a, b) => a + b.area, 0) / vw * 100), top: list.sort((a, b) => b.area - a.area).slice(0, 6) }; };
  const idle = async () => { const d = []; let last = performance.now(); for (let i = 0; i < 40; i++) { await raf(); const n = performance.now(); d.push(n - last); last = n; } return { med: +med(d).toFixed(1), p95: +d.sort((a, b) => a - b)[Math.floor(d.length * 0.95)].toFixed(1), fps: +(1000 / med(d)).toFixed(1) }; };
  const scrollBench = async () => {
    const sbs = [...document.querySelectorAll('[class*="wSkVaW_scrollBody"]')].filter((el) => el.scrollHeight > el.clientHeight + 40);
    const sb = sbs[0]; if (!sb) return { skipped: 'no scrollable conversation' };
    const d = []; let last = performance.now();
    for (let i = 0; i < 80; i++) { sb.scrollTop = Math.min(sb.scrollHeight, sb.scrollTop + 6); await raf(); const n = performance.now(); d.push(n - last); last = n; }
    sb.scrollTop = 0;
    const s = [...d].sort((a, b) => a - b);
    return { frames: d.length, med: +med(d).toFixed(1), p95: +s[Math.floor(s.length * 0.95)].toFixed(1), max: +s[s.length - 1].toFixed(1), over33: d.filter((x) => x > 33).length, over50: d.filter((x) => x > 50).length };
  };
  const openSettings = async () => {
    const t0 = performance.now();
    const navs = [...document.querySelectorAll('nav')];
    let more = null; for (const n of navs) { more = [...n.querySelectorAll('button')].find((b) => (b.textContent || '').trim() === '更多' || (b.getAttribute('aria-label') || '').trim() === '更多'); if (more) break; }
    if (!more) return { skipped: 'no 更多 button' };
    more.click();
    const item = await waitFor(() => [...document.querySelectorAll('[role="menuitem"], [role="menu"] button, [role="menu"] [role="menuitem"]')].find((el) => /设置|Settings/.test(el.textContent || '')));
    if (!item) return { skipped: 'no settings menu item' };
    item.click();
    const ov = await waitFor(() => document.querySelector('.VOzbGW_overlay, [data-shortcut-modal="settings"]'));
    await doubleRaf();
    const t1 = performance.now();
    return { ms: +(t1 - t0).toFixed(0) };
  };
  const openPluginsPanel = async () => {
    const t0 = performance.now();
    const link = await waitFor(() => [...document.querySelectorAll('[role="tab"], [role="link"], [role="button"], [role="menuitem"], nav *, aside *')].find((el) => el.children.length < 4 && /^内置插件/.test((el.textContent || '').trim())));
    if (!link) return { skipped: 'no 内置插件 nav item' };
    const main = document.querySelector('.VOzbGW_panel') || document.body;
    const before = (main.textContent || '').length;
    link.click();
    await waitFor(() => ((main.textContent || '').length !== before) || document.querySelector('[data-testid*="plugin"], [class*="plugin"]'));
    await doubleRaf();
    const t1 = performance.now();
    return { ms: +(t1 - t0).toFixed(0) };
  };
  const closeOverlays = async () => { for (let i = 0; i < 3; i++) { document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true })); window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true })); await sleep(150); } const ov = document.querySelector('.VOzbGW_overlay'); if (ov) { const x = [...ov.querySelectorAll('button')].find((b) => /close|关闭/i.test(b.getAttribute('aria-label') || '')); if (x) x.click(); } await sleep(300); return !document.querySelector('.VOzbGW_overlay'); };
  const switchSession = async () => {
    const rows = [...document.querySelectorAll('.YDXeBa_sessionRow')];
    if (rows.length < 2) return { skipped: 'need ≥2 sessions' };
    const ack = []; const paint = [];
    for (let k = 0; k < 3; k++) {
      const target = rows[(k + 1) % rows.length];
      const cls = rows.map((r) => r.getAttribute('class'));
      const t0 = performance.now();
      target.click();
      // UI acknowledgement = any row's class list changes (active marker moves).
      const acked = await waitFor(() => rows.some((r, i) => r.getAttribute('class') !== cls[i]), 4000);
      const t1 = performance.now();
      await doubleRaf();
      const t2 = performance.now();
      ack.push(acked ? +(t1 - t0).toFixed(0) : -1);
      paint.push(+(t2 - t0).toFixed(0));
      await sleep(700);
    }
    return { ackMs: ack, paintMs: paint, medAck: +med(ack.filter((x) => x >= 0)).toFixed(0), medPaint: +med(paint).toFixed(0) };
  };
`;

const PAGE1 = `(async () => {
  ${HELPERS}
  const out = { viewport: [innerWidth, innerHeight], theme: document.body.getAttribute('data-dsh-theme-id') };
  out.backdropAsIs = bfSurvey();
  out.idleAsIs = await idle();
  out.scrollAsIs = await scrollBench();
  out.settingsAsIs = await openSettings(); out.settingsClosed = await closeOverlays();
  out.switchAsIs = await switchSession();
  return out;
})()`;

const PAGE2 = `(async () => {
  ${HELPERS}
  const st = document.createElement('style'); st.id = 'bench-nobf';
  st.textContent = '*,*::before,*::after{backdrop-filter:none!important;-webkit-backdrop-filter:none!important}';
  document.head.appendChild(st); await doubleRaf(); await sleep(300);
  const out = {};
  out.backdropNoBF = bfSurvey();
  out.idleNoBF = await idle();
  out.scrollNoBF = await scrollBench();
  out.settingsNoBF = await openSettings(); out.pluginsNoBF = await openPluginsPanel(); await closeOverlays();
  st.remove();
  return out;
})()`;

app.whenReady().then(async () => {
  const win = new BrowserWindow({
    width: 1440, height: 900, show: true,
    webPreferences: { backgroundThrottling: false, sandbox: true, contextIsolation: true, nodeIntegration: false },
  });
  const t0 = Date.now();
  await win.loadURL(URL);
  console.error('[bench] loaded');
  for (let i = 0; i < 120; i++) {
    const ok = await win.webContents.executeJavaScript(`!!(document.querySelector('header.wSkVaW_header') && document.querySelectorAll('.YDXeBa_sessionRow').length)`).catch(() => false);
    if (ok) break;
    await sleep(500);
  }
  const shellReadyMs = Date.now() - t0;
  console.error('[bench] shellReady ' + shellReadyMs + 'ms');
  await sleep(2500); // let post-boot work (sessions, model list) settle
  const r1 = await win.webContents.executeJavaScript(PAGE1).catch((e) => ({ error: String(e && e.message || e) }));
  console.error('[bench] asIs done');
  const r2 = await win.webContents.executeJavaScript(PAGE2).catch((e) => ({ error: String(e && e.message || e) }));
  console.error('[bench] noBf done');
  const gpu = app.getGPUFeatureStatus();
  console.log(JSON.stringify({ mode: GPU ? 'GPU' : 'software', shellReadyMs, gpu: { gpu_compositing: gpu.gpu_compositing, rasterization: gpu.rasterization, WebGL: gpu.webgl }, ...r1, ...r2 }, null, 2));
  process.exit(0);
});
