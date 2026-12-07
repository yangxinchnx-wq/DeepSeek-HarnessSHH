// CDP diagnostic: inspect the renderer's drag-hook state in the Electron window.
const list = await (await fetch('http://127.0.0.1:9222/json/list')).json();
const pages = list.filter((t) => t.type === 'page');
console.log('targets:', pages.map((p) => p.title));
const target = pages.find((p) => p.url.includes('127.0.0.1:3080')) || pages[0];
if (!target) { console.log('NO PAGE TARGET'); process.exit(1); }
console.log('using:', target.title, target.url.slice(0, 60));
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
  const header = document.querySelector('[data-window-drag="true"]');
  const hook = !!window.__dshShellDragHook;
  const shellApi = !!window.dshDesktopShell;
  const headerInfo = header ? {
    tag: header.tagName,
    appRegion: getComputedStyle(header).webkitAppRegion || getComputedStyle(header).appRegion,
    rect: JSON.stringify(header.getBoundingClientRect()),
  } : null;
  // any ancestor chain check for a point roughly 600px right / 25px down inside header
  const el = header ? document.elementFromPoint(
    header.getBoundingClientRect().left + Math.min(600, header.getBoundingClientRect().width - 20),
    header.getBoundingClientRect().top + 25
  ) : null;
  const elInfo = el ? { tag: el.tagName, cls: String(el.className).slice(0, 80), appRegion: getComputedStyle(el).webkitAppRegion || getComputedStyle(el).appRegion } : null;
  const styles = [...document.styleSheets].map((s) => { try { return (s.ownerNode && s.ownerNode.id) || 'inline'; } catch (_e) { return 'err'; } });
  const brandStyle = !!document.getElementById('dsh-harness-brand-css');
  const lumStyle = !!document.getElementById('dsh-harness-luminex-css');
  return JSON.stringify({ hook, shellApi, headerInfo, elInfo, brandStyle, lumStyle, styleNodes: styles.slice(0, 12) });
})()`;
const res = await send('Runtime.evaluate', { expression: expr, returnByValue: true });
console.log(res.result.value ?? JSON.stringify(res.result));
ws.close();
process.exit(0);
