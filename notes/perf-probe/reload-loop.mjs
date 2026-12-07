// Reload the shell page N times and record mount success + boot errors each time.
// usage: node reload-loop.mjs [N=6]
import { connectPage, sleep } from './cdp-lib.mjs';
const N = Number(process.argv[2] || 6);
const cdp = await connectPage();
await cdp.send('Runtime.enable');
await cdp.send('Log.enable');
await cdp.send('Page.enable');
let logs = [];
cdp.on((m) => {
  if (m.method === 'Runtime.exceptionThrown') logs.push('EXC ' + (m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text || '').replace(/\s+/g, ' ').slice(0, 260));
  else if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') logs.push('ERR ' + m.params.args.map((a) => a.value ?? a.description ?? '').join(' ').replace(/\s+/g, ' ').slice(0, 260));
});
const results = [];
for (let i = 0; i < N; i++) {
  logs = [];
  const t0 = Date.now();
  await cdp.send('Page.reload', { ignoreCache: false });
  let mountedAt = null; let state = '';
  while (Date.now() - t0 < 30000) {
    await sleep(250);
    state = await cdp.evaluate(`JSON.stringify({ root: document.getElementById('root') ? document.getElementById('root').children.length : -1, header: !!document.querySelector('header.wSkVaW_header'), rows: document.querySelectorAll('.YDXeBa_sessionRow').length })`).catch(() => 'nav');
    if (state !== 'nav' && state.includes('"header":true')) { mountedAt = Date.now() - t0; break; }
  }
  await sleep(2500); // did it survive?
  const after = await cdp.evaluate(`JSON.stringify({ root: document.getElementById('root') ? document.getElementById('root').children.length : -1, header: !!document.querySelector('header.wSkVaW_header'), rows: document.querySelectorAll('.YDXeBa_sessionRow').length })`).catch(() => 'nav');
  results.push({ run: i + 1, mountedMs: mountedAt, after: JSON.parse(after), errors: logs.filter((l) => !/Insecure Content-Security|Electon Security|Electron Security/i.test(l)).slice(0, 4) });
  process.stderr.write(`[reload ${i + 1}/${N}] mounted=${mountedAt}ms after=${after} errors=${logs.length}\n`);
}
console.log(JSON.stringify(results, null, 1));
cdp.close();
process.exit(0);
