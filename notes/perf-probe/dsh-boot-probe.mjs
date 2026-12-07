// Isolated dsh web boot probe: copies ~/.dsh to a temp DSH_HOME, boots dsh on a
// free port, times the boot phases, then kills it. Never touches the running instance.
import { spawn, execSync } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
const repo = process.cwd();
const mode = process.argv[2] || 'cold';           // cold = fresh copy; warm = reuse existing copy
const runs = Number(process.argv[3] || 1);
const home = path.join(os.tmpdir(), 'dsh-probe-home');
const PORT = 3099;
const CC = process.env.PROBE_COMPILE_CACHE || '';
const extraEnv = CC ? { NODE_COMPILE_CACHE: CC } : {};
const src = path.join(os.homedir(), '.dsh');
if (mode === 'cold' || !fs.existsSync(home)) {
  if (fs.existsSync(home)) fs.rmSync(home, { recursive: true, force: true });
  const t = performance.now();
  try {
    execSync(`robocopy "${src}" "${home}" /E /NFL /NDL /NJH /NJS /NC /NS /NP /XD logs`, { stdio: 'ignore' });
  } catch (e) {
    // robocopy: exit code 1 = files copied (success); >= 8 is a real failure
    if ((e.status ?? 99) >= 8) throw e;
  }
  console.log(`copied ~/.dsh 鈫?temp home in ${Math.round(performance.now() - t)} ms`);
}
if (CC) fs.mkdirSync(CC, { recursive: true });
const waitPort = (port, timeoutMs) => new Promise((resolve, reject) => {
  const started = Date.now();
  const tryOnce = () => {
    const s = net.connect(port, '127.0.0.1');
    s.once('connect', () => { s.destroy(); resolve(Date.now() - started); });
    s.once('error', () => { s.destroy(); if (Date.now() - started > timeoutMs) reject(new Error('port timeout')); else setTimeout(tryOnce, 15); });
  };
  tryOnce();
});
const fmt = (ms) => String(Math.round(ms)).padStart(6) + ' ms';
for (let run = 1; run <= runs; run++) {
  const t0 = performance.now();
  const child = spawn(process.execPath, [path.join(repo, 'node_modules', '@deepseek-ai', 'dsh', 'lib', 'bin.js'), 'web', '--no-open', '--port', String(PORT)], {
    cwd: repo,
    env: { ...process.env, ...extraEnv, DEEPSEEK_API_KEY: 'dsh-local-gateway-key', DSH_HOME: home, DSH_PROFILE: 'web', PURGE_PROFILE_DIR: path.join(home, 'profiles', 'web'), DSH_BASE: path.join(repo, 'node_modules', '@deepseek-ai'), DSH_CONTAINER_MANAGED: '1' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let out = ''; let tokenAt = 0; let tokenUrl = '';
  const onOut = (chunk) => { out += chunk.toString('utf8'); if (!tokenUrl) { const m = /http:\/\/127\.0\.0\.1:\d+\/\?token=[^\s]+/.exec(out); if (m) { tokenUrl = m[0]; tokenAt = performance.now() - t0; } } };
  child.stdout.on('data', onOut); child.stderr.on('data', onOut);
  try {
    const portMs = await waitPort(PORT, 90000);
    console.log(`--- run ${run} (${mode}) ---`);
    console.log('spawn 鈫?TCP port open           =', fmt(portMs));
    for (let i = 0; i < 400 && !tokenUrl; i++) await new Promise((r) => setTimeout(r, 25));
    console.log('spawn 鈫?"dsh web:" token line  =', fmt(tokenAt));
    const ex = await fetch(tokenUrl, { redirect: 'manual' });
    const cookies = typeof ex.headers.getSetCookie === 'function' ? ex.headers.getSetCookie() : [];
    const cookie = cookies.map((c) => c.split(';')[0]).join('; ');
    let t = performance.now(); const html = await fetch(`http://127.0.0.1:${PORT}/`, { headers: { cookie } }); const htmlTtfb = performance.now() - t; const htmlText = await html.text();
    console.log('token exchange 鈫?GET / TTFB     =', fmt(htmlTtfb), `(${htmlText.length} bytes, ${cookies.length} cookie(s))`);
    const srcs = [...htmlText.matchAll(/<script[^>]+src="([^"]+)"/g)].map((m) => m[1]);
    for (const s of srcs.slice(0, 6)) {
      const s2 = s.replace(/&amp;/g, '&');
      const u = s2.startsWith('http') ? s2 : `http://127.0.0.1:${PORT}${s2.startsWith('/') ? '' : '/'}${s2}`;
      t = performance.now(); const r = await fetch(u, { headers: { cookie } }); const first = await r.body.getReader().read(); const ttfb = performance.now() - t;
      let total = first.value ? first.value.length : 0; while (true) { const { done, value } = await r.body.getReader().read(); if (done) break; total += value.length; }
      console.log('   script TTFB/size             =', fmt(ttfb), `${(total / 1048576).toFixed(2)} MB  ${s.slice(0, 70)}  [${r.headers.get('cache-control') || '-'}]`);
    }
    // plugins combo: pull the first /plugins/ URL from index.js if present
    const idx = srcs.find((s) => /index\./.test(s));
    if (idx) { const js = await (await fetch(`http://127.0.0.1:${PORT}${idx}`.replace(/\/\//g, '/').replace('http:/127', 'http://127'), { headers: { cookie } })).text(); const m = /\/plugins\/[^\s"'`)]{20,}/.exec(js); console.log('   /plugins/ reference in index.js:', m ? m[0].slice(0, 90) : '(none)'); }
  } catch (e) { console.log('probe error:', e.message); console.log(out.split('\n').slice(-15).join('\n')); }
  finally { try { execSync(`taskkill /PID ${child.pid} /T /F`, { stdio: 'ignore' }); } catch {} }
  const lines = out.split('\n').filter((l) => l.trim());
  console.log(`   dsh stdout: ${lines.length} line(s); first: ${lines[0]?.slice(0, 100)}`);
  if (run < runs) await new Promise((r) => setTimeout(r, 1500));
}


