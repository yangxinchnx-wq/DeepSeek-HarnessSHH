// Inspect the element under a client point in the Electron window via CDP.
// Usage: node inspect-point.mjs <x> <y>
import WebSocket from 'ws';

const x = Number(process.argv[2] || 600);
const y = Number(process.argv[3] || 45);

const res = await fetch('http://127.0.0.1:9222/json');
const targets = await res.json();
const page = targets.find((t) => t.type === 'page' && t.url.includes('127.0.0.1:3000'));
if (!page) {
  console.log('PAGE_NOT_FOUND', targets.map((t) => `${t.type}:${t.url}`).join(' | '));
  process.exit(1);
}

const ws = new WebSocket(page.webSocketDebuggerUrl);
let id = 0;
const pending = new Map();
const send = (method, params) =>
  new Promise((resolve) => {
    const mid = ++id;
    pending.set(mid, resolve);
    ws.send(JSON.stringify({ id: mid, method, params }));
  });
ws.on('message', (data) => {
  const msg = JSON.parse(data.toString());
  if (msg.id && pending.has(msg.id)) {
    pending.get(msg.id)(msg.result);
    pending.delete(msg.id);
  }
});
await new Promise((r) => ws.once('open', r));

const expr = `(function(){
  const el = document.elementFromPoint(${x}, ${y});
  if (!el) return { none: true };
  const out = [];
  let cur = el;
  while (cur && out.length < 8) {
    const cs = getComputedStyle(cur);
    const r = cs.webkitAppRegion || cs.appRegion || 'none';
    out.push({
      tag: cur.tagName,
      cls: String(cur.className).slice(0, 60),
      id: cur.id || '',
      role: cur.getAttribute && cur.getAttribute('role'),
      region: r,
      pointerEvents: cs.pointerEvents,
      rect: (function(){ const b = cur.getBoundingClientRect(); return [Math.round(b.left), Math.round(b.top), Math.round(b.width), Math.round(b.height)]; })(),
      text: (cur.textContent || '').trim().slice(0, 30),
    });
    cur = cur.parentElement;
  }
  return out;
})()`;
const result = await send('Runtime.evaluate', { expression: expr, returnByValue: true });
console.log(JSON.stringify(result.result?.value, null, 1));
ws.close();
process.exit(0);
