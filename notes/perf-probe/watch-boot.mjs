// Reload the shell page and collect console errors / exceptions / failed requests during boot.
import { connectPage, sleep } from './cdp-lib.mjs';
const cdp = await connectPage();
const logs = [];
cdp.on((m) => {
  if (m.method === 'Runtime.exceptionThrown') logs.push('EXC ' + (m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text || '').slice(0, 400));
  else if (m.method === 'Runtime.consoleAPICalled' && ['error', 'warning', 'assert'].includes(m.params.type)) logs.push('CONSOLE.' + m.params.type + ' ' + m.params.args.map((a) => a.value ?? a.description ?? '').join(' ').slice(0, 400));
  else if (m.method === 'Log.entryAdded' && m.params.entry.level !== 'verbose') logs.push('LOG.' + m.params.entry.level + ' ' + (m.params.entry.text || '').slice(0, 300) + (m.params.entry.url ? ' @' + m.params.entry.url.slice(-80) : ''));
  else if (m.method === 'Network.loadingFailed') logs.push('NETFAIL ' + m.params.errorText + ' ' + m.params.type);
  else if (m.method === 'Network.responseReceived' && m.params.response.status >= 400) logs.push('HTTP' + m.params.response.status + ' ' + m.params.response.url.slice(0, 140));
});
await cdp.send('Runtime.enable');
await cdp.send('Log.enable');
await cdp.send('Network.enable');
await cdp.send('Page.enable');
await cdp.send('Page.reload', { ignoreCache: false });
const t0 = Date.now();
let mounted = false;
while (Date.now() - t0 < 40000) {
  await sleep(1000);
  const st = await cdp.evaluate(`JSON.stringify({ root: document.getElementById('root') ? document.getElementById('root').children.length : -1, header: !!document.querySelector('header.wSkVaW_header'), rows: document.querySelectorAll('.YDXeBa_sessionRow').length })`).catch((e) => 'eval-err ' + e.message);
  if (st.includes('"header":true')) { mounted = true; console.log('mounted after ' + (Date.now() - t0) + 'ms: ' + st); break; }
  if (Date.now() - t0 === 1000) console.log('t=1s ' + st);
}
if (!mounted) console.log('NOT mounted after 40s; last state: ' + await cdp.evaluate(`JSON.stringify({ root: document.getElementById('root') ? document.getElementById('root').children.length : -1, text: (document.body.innerText || '').slice(0, 200) })`));
console.log('--- boot log entries (' + logs.length + ') ---');
for (const l of logs.slice(0, 40)) console.log(l);
cdp.close();
process.exit(0);
