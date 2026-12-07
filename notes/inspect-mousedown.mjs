// Record what a real mousedown at a point looks like inside the Electron page.
// Temporarily neuters startWindowDrag so the native move loop is not entered.
// Usage: node inspect-mousedown.mjs <x> <y>
import WebSocket from 'ws';

const x = Number(process.argv[2] || 900);
const y = Number(process.argv[3] || 26);

const res = await fetch('http://127.0.0.1:9222/json');
const targets = await res.json();
const page = targets.find((t) => t.type === 'page' && t.url.includes('127.0.0.1:3000'));
if (!page) { console.log('PAGE_NOT_FOUND'); process.exit(1); }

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
  if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg.result); pending.delete(msg.id); }
});
await new Promise((r) => ws.once('open', r));

const setup = `(function(){
  window.__dshDesktopShellSaved = window.dshDesktopShell;
  try {
    Object.defineProperty(window, 'dshDesktopShell', { value: { reportTheme: () => {}, startWindowDrag: () => { window.__dragStartCalled = (window.__dragStartCalled||0)+1; }, toggleMaximize: () => {} }, configurable: true });
  } catch (e) { return 'defineFailed: ' + e.message; }
  window.__down = null;
  window.__rec = (e) => {
    const chain = [];
    let el = e.target;
    while (el && el.nodeType === 1 && chain.length < 6) {
      const cs = getComputedStyle(el);
      chain.push({ tag: el.tagName, cls: String(el.className).slice(0,40), region: cs.webkitAppRegion || cs.appRegion || 'none' });
      el = el.parentElement;
    }
    window.__down = { x: e.clientX, y: e.clientY, button: e.button, defaultPrevented: e.defaultPrevented, isTrusted: e.isTrusted, chain };
  };
  window.addEventListener('mousedown', window.__rec, true);
  return 'ok';
})()`;
await send('Runtime.evaluate', { expression: setup });

await send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 1 });
await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', buttons: 0, clickCount: 1 });
await new Promise((r) => setTimeout(r, 300));

const result = await send('Runtime.evaluate', { expression: `JSON.stringify({ down: window.__down, dragStartCalled: window.__dragStartCalled || 0 })`, returnByValue: true });
console.log(result.result?.value);
const cleanup = `(function(){
  window.removeEventListener('mousedown', window.__rec, true);
  try { Object.defineProperty(window, 'dshDesktopShell', { value: window.__dshDesktopShellSaved, configurable: true }); } catch (e) {}
  return 'restored';
})()`;
await send('Runtime.evaluate', { expression: cleanup });
ws.close();
process.exit(0);
