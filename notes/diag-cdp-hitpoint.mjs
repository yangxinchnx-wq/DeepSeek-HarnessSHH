// CDP: what is at the physical test point (740,15) -> CSS (1295, 26.25)?
const list = await (await fetch('http://127.0.0.1:9222/json/list')).json();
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
const expr = `(() => {
  const pts = [[1295, 26], [1100, 26], [900, 26], [700, 26], [400, 26], [1295, 10], [1420, 40]];
  const out = [];
  for (const [x, y] of pts) {
    const el = document.elementFromPoint(x, y);
    if (!el) { out.push(x + ',' + y + ' -> null'); continue; }
    let chain = [];
    let cur = el;
    for (let i = 0; i < 6 && cur; i++) {
      const cs = getComputedStyle(cur);
      chain.push(cur.tagName + (typeof cur.className === 'string' && cur.className ? '.' + cur.className.split(' ')[0].slice(0, 24) : '') + ':' + cs.webkitAppRegion);
      cur = cur.parentElement;
    }
    out.push(x + ',' + y + ' -> ' + chain.join(' | '));
  }
  const hook = window.__dshShellDragHook;
  return JSON.stringify({ hook: hook ? Object.keys(hook) : null, lines: out }, null, 1);
})()`;
const res = await send('Runtime.evaluate', { expression: expr, returnByValue: true });
console.log(res.result.value);
ws.close();
process.exit(0);
