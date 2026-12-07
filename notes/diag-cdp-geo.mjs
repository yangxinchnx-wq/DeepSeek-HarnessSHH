// CDP: window geometry self-report.
const list = await (await fetch('http://127.0.0.1:9222/json/list')).json();
console.log('targets:', JSON.stringify(list.filter((t) => t.type === 'page').map((t) => ({ title: t.title, url: t.url.slice(0, 50) }))));
const target = list.find((t) => t.type === 'page');
const ws = new WebSocket(target.webSocketDebuggerUrl);
let id = 0;
const pending = new Map();
const send = (method, params) => new Promise((resolve, reject) => {
  const mid = ++id;
  pending.set(mid, { resolve, reject });
  ws.send(JSON.stringify({ id: mid, method, params }));
});
ws.onmessage = (ev) => {
  const msg = JSON.parse(ev.data);
  if (msg.id && pending.has(msg.id)) {
    const { resolve, reject } = pending.get(msg.id);
    pending.delete(msg.id);
    msg.error ? reject(new Error(JSON.stringify(msg.error))) : resolve(msg.result);
  }
};
await new Promise((r) => (ws.onopen = r));
const expr = `JSON.stringify({
  dpr: devicePixelRatio,
  inner: [innerWidth, innerHeight],
  outer: [outerWidth, outerHeight],
  screenX: window.screenX, screenY: window.screenY,
  screen: [screen.width, screen.height],
  visibility: document.visibilityState,
  focused: document.hasFocus(),
})`;
const res = await send('Runtime.evaluate', { expression: expr, returnByValue: true });
console.log(res.result.value);
ws.close();
process.exit(0);
