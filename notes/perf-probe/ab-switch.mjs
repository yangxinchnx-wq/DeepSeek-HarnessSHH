// A/B: cost of N session switches (main-thread metrics + frame intervals), run as
//   node ab-switch.mjs alive     (syncLoop running)
//   node ab-switch.mjs killed    (syncLoop neutralised via rAF name filter — irreversible until reload)
import { connectPage, sleep } from './cdp-lib.mjs';
const mode = process.argv[2] || 'alive';
const N = Number(process.argv[3] || 6);
const cdp = await connectPage();
await cdp.send('Performance.enable');
const KEYS = ['TaskDuration', 'ScriptDuration', 'LayoutDuration', 'RecalcStyleDuration', 'LayoutCount', 'RecalcStyleCount'];
const metrics = async () => { const { metrics: l } = await cdp.send('Performance.getMetrics'); const m = {}; for (const x of l) if (KEYS.includes(x.name)) m[x.name] = x.value; return m; };
if (mode === 'killed') {
  await cdp.evaluate(`(() => { const orig = window.requestAnimationFrame; window.requestAnimationFrame = (cb) => cb && cb.name === 'syncLoop' ? 0 : orig(cb); return 'syncLoop neutralised'; })()`);
  await sleep(500);
}
const m0 = await metrics();
const r = await cdp.evaluate(`(async () => {
  const raf = () => new Promise((r) => requestAnimationFrame(r));
  const frames = []; let last = performance.now(); let stop = false;
  const loop = (t) => { frames.push(t - last); last = t; if (!stop) requestAnimationFrame(loop); };
  requestAnimationFrame(loop);
  const out = [];
  for (let i = 0; i < ${N}; i++) {
    const rows = [...document.querySelectorAll('.YDXeBa_sessionRow')];
    const row = rows[(i * 2 + 1) % rows.length];
    const before = rows.map((x) => x.getAttribute('class'));
    const t0 = performance.now(); row.click(); const t1 = performance.now();
    const tEnd = t0 + 6000;
    while (performance.now() < tEnd) { const ok = rows.some((x, j) => x.getAttribute('class') !== before[j]); if (ok) break; await raf(); }
    await raf(); await raf();
    const t2 = performance.now();
    out.push({ clickSync: +(t1 - t0).toFixed(0), paint: +(t2 - t0).toFixed(0) });
    await new Promise((r) => setTimeout(r, 500));
  }
  stop = true;
  return { out, frames };
})()`);
const m1 = await metrics();
const d = {}; for (const k of KEYS) d[k] = +(m1[k] - m0[k]).toFixed(3);
const fr = r.frames.filter((x) => x > 0).sort((a, b) => a - b);
console.log(JSON.stringify({
  mode, switches: N,
  perSwitch: { taskMs: +(d.TaskDuration * 1000 / N).toFixed(0), scriptMs: +(d.ScriptDuration * 1000 / N).toFixed(0), layoutMs: +(d.LayoutDuration * 1000 / N).toFixed(0), recalcMs: +(d.RecalcStyleDuration * 1000 / N).toFixed(0), layouts: +(d.LayoutCount / N).toFixed(1), recalcs: +(d.RecalcStyleCount / N).toFixed(0) },
  total: d,
  frames: { n: fr.length, p50: +fr[Math.floor(fr.length * 0.5)].toFixed(1), p95: +fr[Math.floor(fr.length * 0.95)].toFixed(1), max: +fr[fr.length - 1].toFixed(0), over34: fr.filter((x) => x > 34).length, over50: fr.filter((x) => x > 50).length },
  clickSync: r.out.map((x) => x.clickSync), paint: r.out.map((x) => x.paint),
}, null, 1));
cdp.close();
process.exit(0);
