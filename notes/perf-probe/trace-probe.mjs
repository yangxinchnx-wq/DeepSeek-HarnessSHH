// Trace-based main-thread anatomy for the live shell: what native work (style / layout / paint /
// commit / GC / compile / IPC) fills the renderer main thread in each scenario.
// usage: node notes/perf-probe/trace-probe.mjs [scenario,scenario]   (default: idle,switch,hover,typing)
import fs from 'node:fs';
import { connectPage, traceScenario, summarizeTrace, framesFromTrace, sleep } from './cdp-lib.mjs';

const OUT = process.env.TRACE_OUT || 'notes/perf-probe/trace-result.json';
const want = (process.argv[2] || 'idle,switch,hover,typing').split(',');
const SAVE_RAW = process.env.TRACE_RAW === '1';
const cdp = await connectPage();
await cdp.send('Page.enable');
await cdp.send('Runtime.enable');

const rows = await cdp.evaluate(`(() => { const rs = [...document.querySelectorAll('.YDXeBa_sessionRow')]; return rs.length; })()`);
const mouse = (type, x, y, extra = {}) => cdp.send('Input.dispatchMouseEvent', { type, x, y, button: 'none', pointerType: 'mouse', ...extra });

const scenarios = {
  async idle() { await sleep(4000); return {}; },
  async switch() {
    const n = Math.min(rows, 6);
    const r = await cdp.evaluate(`(async () => {
      const raf = () => new Promise((r) => requestAnimationFrame(r));
      const rs0 = [...document.querySelectorAll('.YDXeBa_sessionRow')];
      const out = [];
      for (let k = 0; k < 2; k++) {
        for (let i = 0; i < ${n}; i++) {
          const rows = [...document.querySelectorAll('.YDXeBa_sessionRow')]; const row = rows[i]; if (!row) continue;
          const before = rows.map((x) => x.getAttribute('class'));
          const t0 = performance.now(); row.click();
          const t1 = performance.now();
          await new Promise((r) => setTimeout(r, 500));
          out.push(+(t1 - t0).toFixed(0));
        }
      }
      return out;
    })()`);
    return { clickSyncMs: r };
  },
  async hover() {
    const pts = await cdp.evaluate(`(() => { const out = []; for (const r of document.querySelectorAll('.YDXeBa_sessionRow, .wSkVaW_browserTab, nav button')) { const b = r.getBoundingClientRect(); if (b.width && b.height < 80) out.push([b.left + b.width / 2, b.top + b.height / 2]); } return out; })()`);
    let x = pts[0]?.[0] || 700, y = pts[0]?.[1] || 500;
    await mouse('mouseMoved', x, y);
    for (const [px, py] of pts) {
      for (let s = 1; s <= 3; s++) { await mouse('mouseMoved', x + ((px - x) * s) / 3, y + ((py - y) * s) / 3); await sleep(10); }
      x = px; y = py; await sleep(70);
    }
    return { points: pts.length };
  },
  async typing() {
    const ok = await cdp.evaluate(`(() => { const c = [...document.querySelectorAll('[contenteditable="true"], textarea')].find((el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0; }); if (!c) return false; c.focus(); return document.activeElement === c; })()`);
    if (!ok) return { skipped: 'no composer' };
    const text = 'trace typing probe 0123456789 abcdefghijklmnop';
    for (const ch of text) {
      await cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', text: ch, key: ch, unmodifiedText: ch });
      await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', key: ch });
      await sleep(40);
    }
    await cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'a', code: 'KeyA', modifiers: 2, windowsVirtualKeyCode: 65 });
    await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'a', code: 'KeyA', modifiers: 2, windowsVirtualKeyCode: 65 });
    await cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Backspace', code: 'Backspace', windowsVirtualKeyCode: 8 });
    await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Backspace', code: 'Backspace', windowsVirtualKeyCode: 8 });
    await sleep(300);
    return { chars: text.length };
  },
};

const result = { at: new Date().toISOString(), rows, scenarios: {} };
for (const name of want) {
  if (!scenarios[name]) continue;
  process.stderr.write(`[trace] ${name} …\n`);
  const { events, t0, t1, extra } = await traceScenario(cdp, scenarios[name]);
  const summary = summarizeTrace(events);
  const frames = framesFromTrace(events);
  result.scenarios[name] = { wallMs: +(t1 - t0).toFixed(0), events: events.length, ...summary, frames, ...extra };
  if (SAVE_RAW) fs.writeFileSync(`notes/perf-probe/trace-${name}.json`, JSON.stringify({ traceEvents: events }));
  process.stderr.write(`[trace] ${name} done: ${events.length} events, span ${summary.spanMs}ms\n`);
}
fs.writeFileSync(OUT, JSON.stringify(result, null, 1));
for (const [name, s] of Object.entries(result.scenarios)) {
  console.log(`\n===== ${name} (wall ${s.wallMs}ms, trace span ${s.spanMs}ms) ${JSON.stringify({ clickSyncMs: s.clickSyncMs, points: s.points, chars: s.chars, skipped: s.skipped })}`);
  console.log('renderer main thread by event (ms, count):');
  for (const t of s.topLevelByName.slice(0, 36)) console.log(`  ${String(t.ms).padStart(8)}  x${String(t.count).padStart(5)}  ${t.name}`);
  console.log('big events (>=20ms):');
  for (const b of s.bigEvents.slice(0, 14)) console.log(`  @${String(b.at).padStart(6)}ms ${String(b.ms).padStart(6)}ms ${b.name}  ${b.args.slice(0, 160)}`);
  console.log('invalidations: ' + JSON.stringify(s.invalidations.slice(0, 8)));
}
console.log('\nsaved ' + OUT);
cdp.close();
process.exit(0);
