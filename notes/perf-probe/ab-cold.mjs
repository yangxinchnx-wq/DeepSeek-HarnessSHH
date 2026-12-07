// Cold-switch cost (first render of each session after a fresh page load), with and without the
// harness plugin's syncLoop rAF loop. Mode "killed" installs a rAF name filter via
// Page.addScriptToEvaluateOnNewDocument so the loop never starts; the script is removed at the end
// and the page is reloaded again to restore the pristine state.
// usage: node ab-cold.mjs alive|killed [rows=6]
import { connectPage, sleep } from './cdp-lib.mjs';
const mode = process.argv[2] || 'alive';
const N = Number(process.argv[3] || 6);
const cdp = await connectPage();
await cdp.send('Page.enable');
await cdp.send('Performance.enable');
let scriptId = null;
if (mode === 'killed') {
  ({ identifier: scriptId } = await cdp.send('Page.addScriptToEvaluateOnNewDocument', { source: `(() => { const orig = window.requestAnimationFrame; window.requestAnimationFrame = (cb) => cb && cb.name === 'syncLoop' ? 0 : orig(cb); })();` }));
}
await cdp.send('Page.reload', { ignoreCache: false });
for (let i = 0; i < 120; i++) {
  const ok = await cdp.evaluate(`!!(document.querySelector('header.wSkVaW_header') && document.querySelectorAll('.YDXeBa_sessionRow').length)`).catch(() => false);
  if (ok) break;
  await sleep(500);
}
await sleep(4000); // let post-boot work settle
const KEYS = ['TaskDuration', 'ScriptDuration', 'LayoutDuration', 'RecalcStyleDuration', 'LayoutCount', 'RecalcStyleCount'];
const metrics = async () => { const { metrics: l } = await cdp.send('Performance.getMetrics'); const m = {}; for (const x of l) if (KEYS.includes(x.name)) m[x.name] = x.value; return m; };
const m0 = await metrics();
const r = await cdp.evaluate(`(async () => {
  const raf = () => new Promise((r) => requestAnimationFrame(r));
  const out = [];
  const rows = [...document.querySelectorAll('.YDXeBa_sessionRow')].slice(0, ${N});
  const active0 = rows.findIndex((x) => x.getAttribute('aria-current') === 'true' || x.className.includes('selected'));
  for (let i = 0; i < rows.length; i++) {
    if (i === active0) { out.push({ i, skipped: 'already active' }); continue; }
    const live = [...document.querySelectorAll('.YDXeBa_sessionRow')];
    const row = live[i]; if (!row) continue;
    const before = live.map((x) => x.getAttribute('class'));
    const t0 = performance.now(); row.click(); const t1 = performance.now();
    const tEnd = t0 + 5000;
    while (performance.now() < tEnd) { if (live.some((x, j) => x.getAttribute('class') !== before[j])) break; await raf(); }
    await raf(); await raf(); const t2 = performance.now();
    out.push({ i, title: (row.textContent || '').trim().slice(0, 14), clickSync: +(t1 - t0).toFixed(0), paint: +(t2 - t0).toFixed(0) });
    await new Promise((r) => setTimeout(r, 600));
  }
  return out;
})()`);
const m1 = await metrics();
const d = {}; for (const k of KEYS) d[k] = +(m1[k] - m0[k]).toFixed(3);
const done = r.filter((x) => !x.skipped);
const med = (arr) => { const s = [...arr].sort((a, b) => a - b); return s[Math.floor(s.length / 2)]; };
console.log(JSON.stringify({
  mode, rows: r,
  perSwitch: { n: done.length, clickSyncMedian: med(done.map((x) => x.clickSync)), clickSyncMax: Math.max(...done.map((x) => x.clickSync)), paintMedian: med(done.map((x) => x.paint)), taskMs: +(d.TaskDuration * 1000 / done.length).toFixed(0), scriptMs: +(d.ScriptDuration * 1000 / done.length).toFixed(0), recalcMs: +(d.RecalcStyleDuration * 1000 / done.length).toFixed(0), layoutMs: +(d.LayoutDuration * 1000 / done.length).toFixed(0), recalcs: +(d.RecalcStyleCount / done.length).toFixed(0), layouts: +(d.LayoutCount / done.length).toFixed(0) },
}, null, 1));
if (scriptId) {
  await cdp.send('Page.removeScriptToEvaluateOnNewDocument', { identifier: scriptId });
  await cdp.send('Page.reload', { ignoreCache: false });
  for (let i = 0; i < 120; i++) {
    const ok = await cdp.evaluate(`!!(document.querySelector('header.wSkVaW_header') && document.querySelectorAll('.YDXeBa_sessionRow').length)`).catch(() => false);
    if (ok) break;
    await sleep(500);
  }
  process.stderr.write('pristine state restored (script removed + reload)\n');
}
cdp.close();
process.exit(0);
