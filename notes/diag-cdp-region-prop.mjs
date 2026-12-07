// CDP: exact appRegion property values on the header.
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
  const h = document.querySelector('header');
  const cs = getComputedStyle(h);
  const regionProps = Object.getOwnPropertyNames(cs).filter((n) => n.toLowerCase().includes('region'));
  const tab = document.querySelector('.wSkVaW_browserTab');
  const csTab = tab ? getComputedStyle(tab) : null;
  return JSON.stringify({
    headerWebkit: JSON.stringify(cs.webkitAppRegion),
    headerPlain: JSON.stringify(cs.appRegion),
    regionProps,
    tabWebkit: csTab ? JSON.stringify(csTab.webkitAppRegion) : null,
    tabPlain: csTab ? JSON.stringify(csTab.appRegion) : null,
    ua: navigator.userAgent,
  });
})()`;
const res = await send('Runtime.evaluate', { expression: expr, returnByValue: true });
console.log(res.result.value);
ws.close();
process.exit(0);
