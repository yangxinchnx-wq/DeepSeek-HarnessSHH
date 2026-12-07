// Ad-hoc evaluate in the live shell page over CDP.
// usage: node notes/perf-probe/cdp-eval.mjs "<expression>"        (expression may be a file path: @file.js)
import fs from 'node:fs';
const PORT = Number(process.env.CDP_PORT || 9333);
let expr = process.argv[2];
if (!expr) throw new Error('expression required');
if (expr.startsWith('@')) expr = fs.readFileSync(expr.slice(1), 'utf8');
const targets = await (await fetch(`http://127.0.0.1:${PORT}/json`)).json();
const page = targets.find((t) => t.type === 'page' && /^http:\/\/127\.0\.0\.1:3000/.test(t.url));
if (!page) throw new Error('page target not found');
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = (e) => rej(new Error('ws error ' + e.message)); });
ws.onmessage = (ev) => {
  const msg = JSON.parse(ev.data);
  if (msg.id !== 1) return;
  if (msg.error) { console.error('CDP error ' + JSON.stringify(msg.error)); process.exit(2); }
  if (msg.result.exceptionDetails) { console.error('page exception: ' + (msg.result.exceptionDetails.exception?.description || JSON.stringify(msg.result.exceptionDetails)).slice(0, 2000)); process.exit(3); }
  console.log(typeof msg.result.result.value === 'string' ? msg.result.result.value : JSON.stringify(msg.result.result.value, null, 2));
  ws.close();
  process.exit(0);
};
ws.send(JSON.stringify({ id: 1, method: 'Runtime.evaluate', params: { expression: expr, awaitPromise: true, returnByValue: true } }));
setTimeout(() => { console.error('timeout'); process.exit(4); }, 120000);
