// Build a long conversation in a NEW session via the local gateway (no external quota),
// then measure wheel-scrolling through it and the cold/warm switch cost.
// usage: node longconv.mjs [messages=16]
import fs from 'node:fs';
import { connectPage, sleep } from './cdp-lib.mjs';
const N = Number(process.argv[2] || 16);
const cdp = await connectPage();
await cdp.send('Performance.enable');
const KEYS = ['TaskDuration', 'ScriptDuration', 'LayoutDuration', 'RecalcStyleDuration', 'LayoutCount', 'RecalcStyleCount'];
const metrics = async () => { const { metrics: l } = await cdp.send('Performance.getMetrics'); const m = {}; for (const x of l) if (KEYS.includes(x.name)) m[x.name] = x.value; return m; };
const delta = (a, b) => { const d = {}; for (const k of KEYS) d[k] = +(b[k] - a[k]).toFixed(3); return d; };

// fresh session
await cdp.evaluate(`(async () => { const b = document.querySelector('button.hHd-Xa_newSession'); b.click(); await new Promise((r) => setTimeout(r, 1500)); return true; })()`);
const textLen = () => cdp.evaluate(`(() => { const sb = [...document.querySelectorAll('[class*="wSkVaW_scrollBody"]')].sort((a, b) => b.scrollHeight - a.scrollHeight)[0]; return sb ? (sb.textContent || '').length : 0; })()`);
for (let i = 1; i <= N; i++) {
  await cdp.evaluate(`(() => { const c = document.querySelector('.uV2eYG_input'); c.focus(); return true; })()`);
  await cdp.send('Input.insertText', { text: `长会话性能测试 第 ${i} 条：请简单介绍一下第 ${i} 个要点。` });
  await cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, text: '\r' });
  await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 });
  // wait until the reply has landed (length stable for 1.2s) or 8s
  let prev = await textLen(); let stable = 0;
  for (let k = 0; k < 40; k++) { await sleep(200); const cur = await textLen(); if (cur === prev) { if (++stable >= 6) break; } else { stable = 0; prev = cur; } }
  await sleep(400);
}
const info = await cdp.evaluate(`(() => { const sb = [...document.querySelectorAll('[class*="wSkVaW_scrollBody"]')].sort((a, b) => b.scrollHeight - a.scrollHeight)[0]; const r = sb.getBoundingClientRect(); return { scrollH: sb.scrollHeight, clientH: sb.clientHeight, nodes: document.getElementsByTagName('*').length, textLen: (sb.textContent || '').length, msgs: document.querySelectorAll('[data-message-id], [class*="message"]').length, cx: r.left + r.width / 2, cy: r.top + r.height / 2 }; })()`);
await sleep(1500);
// scroll down in wheel bursts, then up, measuring frame intervals
const m0 = await metrics();
const res = await cdp.evaluate(`(async () => {
  const frames = []; let last = performance.now(); let stop = false;
  const loop = (t) => { frames.push(t - last); last = t; if (!stop) requestAnimationFrame(loop); };
  requestAnimationFrame(loop);
  return { frames, stop: () => { stop = true; } };
})()`);
// NB: functions can't cross the CDP boundary; re-do with an in-page driver
const frames = await cdp.evaluate(`(async () => {
  const sb = [...document.querySelectorAll('[class*="wSkVaW_scrollBody"]')].sort((a, b) => b.scrollHeight - a.scrollHeight)[0];
  const frames = []; let last = performance.now(); let stop = false;
  const loop = (t) => { frames.push(t - last); last = t; if (!stop) requestAnimationFrame(loop); };
  requestAnimationFrame(loop);
  const step = async (d) => { sb.scrollTop += d; await new Promise((r) => requestAnimationFrame(r)); };
  for (let i = 0; i < 90; i++) await step(40);   // ~3600px down
  await new Promise((r) => setTimeout(r, 300));
  for (let i = 0; i < 90; i++) await step(-40);
  stop = true;
  return frames;
})()`);
const m1 = await metrics();
const fr = frames.slice(1).sort((a, b) => a - b);
const q = (p) => +fr[Math.min(fr.length - 1, Math.floor(fr.length * p))].toFixed(1);
// typing at the end of the long conversation
const t0 = await metrics();
await cdp.evaluate(`(() => { const c = document.querySelector('.uV2eYG_input'); c.focus(); return true; })()`);
for (const ch of 'typing at the end of a long conversation 0123456789') {
  await cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', text: ch, key: ch, unmodifiedText: ch });
  await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', key: ch });
  await sleep(40);
}
await cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'a', code: 'KeyA', modifiers: 2, windowsVirtualKeyCode: 65 });
await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'a', code: 'KeyA', modifiers: 2, windowsVirtualKeyCode: 65 });
await cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Backspace', code: 'Backspace', windowsVirtualKeyCode: 8 });
await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Backspace', code: 'Backspace', windowsVirtualKeyCode: 8 });
await sleep(300);
const t1 = await metrics();
const out = {
  messages: N, info,
  scroll: { frames: fr.length, p50: q(0.5), p90: q(0.9), p95: q(0.95), max: +fr[fr.length - 1].toFixed(0), over25: fr.filter((x) => x > 25).length, over34: fr.filter((x) => x > 34).length, over50: fr.filter((x) => x > 50).length, metrics: delta(m0, m1) },
  typing: { chars: 48, metrics: delta(t0, t1) },
};
console.log(JSON.stringify(out, null, 1));
fs.writeFileSync('notes/perf-probe/longconv-result.json', JSON.stringify(out, null, 1));
cdp.close();
process.exit(0);
