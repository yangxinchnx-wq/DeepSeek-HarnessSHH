// CDP: inspect drag-flagged elements, class rules, and hit chain at (600,25).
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
  const out = { dragEls: [], hit600: null, headerRule: null, cssVarW: innerWidth, cssVarH: innerHeight };
  document.querySelectorAll('[data-window-drag="true"]').forEach((el) => {
    const r = el.getBoundingClientRect();
    out.dragEls.push({ tag: el.tagName, cls: String(el.className).slice(0, 60), rect: [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)] });
  });
  const el = document.elementFromPoint(600, 25);
  if (el) {
    let chain = [];
    let cur = el;
    for (let i = 0; i < 10 && cur; i++) {
      const r = getComputedStyle(cur);
      chain.push(cur.tagName + (typeof cur.className === 'string' && cur.className ? '.' + cur.className.split(' ')[0].slice(0, 26) : '') + ':' + (r.webkitAppRegion || r.appRegion || 'unset'));
      cur = cur.parentElement;
    }
    out.hit600 = chain.join(' | ');
  }
  // does a .wSkVaW_header rule exist anywhere?
  for (const sheet of document.styleSheets) {
    let rules; try { rules = sheet.cssRules; } catch (_e) { continue; }
    for (const rule of rules) {
      if (rule.selectorText && rule.selectorText.includes('wSkVaW_header')) { out.headerRule = rule.cssText.slice(0, 160); break; }
    }
    if (out.headerRule) break;
  }
  // conversation header element?
  const ch = document.querySelector('header');
  out.headerTag = ch ? { cls: String(ch.className).slice(0, 60), rect: JSON.stringify(ch.getBoundingClientRect()) } : null;
  return JSON.stringify(out, null, 1);
})()`;
const res = await send('Runtime.evaluate', { expression: expr, returnByValue: true });
console.log(res.result.value);
ws.close();
process.exit(0);
