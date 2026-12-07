// CDP diagnostic: elementFromPoint sweep across header/rail to find drag vs no-drag coverage.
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
  const rows = [];
  const targets = [
    ['header @ (130,28)', 130, 28],
    ['header @ (240,28)', 240, 28],
    ['rail @ (8,100)', 8, 100],
    ['rail @ (8,300)', 8, 300],
    ['rail @ (8,600)', 8, 600],
    ['main @ (900,300)', 900, 300],
  ];
  for (const [label, x, y] of targets) {
    const el = document.elementFromPoint(x, y);
    if (!el) { rows.push(label + ' -> null'); continue; }
    let chain = [];
    let cur = el;
    let region = 'none';
    for (let i = 0; i < 8 && cur; i++) {
      const r = getComputedStyle(cur).webkitAppRegion || getComputedStyle(cur).appRegion;
      chain.push(cur.tagName + (cur.className && typeof cur.className === 'string' ? '.' + cur.className.split(' ')[0].slice(0, 24) : '') + ':' + r);
      if (r === 'drag' && region === 'none') region = 'drag';
      cur = cur.parentElement;
    }
    rows.push(label + ' -> ' + chain.join(' | '));
  }
  return rows.join('\\n');
})()`;
const res = await send('Runtime.evaluate', { expression: expr, returnByValue: true });
console.log(res.result.value);
ws.close();
process.exit(0);
