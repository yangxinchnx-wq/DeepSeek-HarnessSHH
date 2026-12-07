import fs from 'node:fs'; import path from 'node:path';
const repo = process.cwd();
const count = (s, re) => (s.match(re) || []).length;
// 1) built harness plugin
const g = path.join(repo, 'node_modules', 'dsh-harness-community', 'glue.js');
if (fs.existsSync(g)) {
  const t = fs.readFileSync(g, 'utf8');
  const lum = /var LUMINEX_CSS = ("(?:[^"\\]|\\.)*");/.exec(t);
  const lumLen = lum ? JSON.parse(lum[1]).length : 0;
  console.log(`built glue.js: ${t.length} bytes; LUMINEX_CSS literal ≈ ${lumLen} bytes (${(lumLen/1024).toFixed(0)} KB)`);
  const lumCss = lum ? JSON.parse(lum[1]) : '';
  console.log(`  LUMINEX_CSS: backdrop-filter=${count(lumCss, /backdrop-filter/g)} box-shadow=${count(lumCss, /box-shadow/g)} filter:blur=${count(lumCss, /filter:\s*blur/g)} @keyframes=${count(lumCss, /@keyframes/g)} transition=${count(lumCss, /transition\s*:/g)} background-image=${count(lumCss, /background-image/g)} data:image=${count(lumCss, /data:image/g)} !important=${count(lumCss, /!important/g)} selectors≈${count(lumCss, /\{/g)}`);
  const uris = lumCss.match(/data:image\/[a-z+]+;base64,[A-Za-z0-9+\/=]{200,}/g) || [];
  console.log(`  embedded data: URIs: ${uris.length}, total ${(uris.reduce((a, u) => a + u.length, 0) / 1024).toFixed(0)} KB, largest ${(Math.max(0, ...uris.map((u) => u.length)) / 1024).toFixed(0)} KB`);
  console.log(`  glue.js overall: backdrop-filter=${count(t, /backdrop-filter/g)} @keyframes=${count(t, /@keyframes/g)} transition=${count(t, /transition\s*:/g)} animation=${count(t, /animation\s*:/g)}`);
}
// 2) all client plugin modules served at startup: sizes by package
const pluginsDir = path.join(repo, 'node_modules');
const items = [];
for (const scope of ['@deepseek-ai']) {
  const base = path.join(pluginsDir, scope);
  for (const name of fs.readdirSync(base)) {
    const pkgDir = path.join(base, name);
    let pkg; try { pkg = JSON.parse(fs.readFileSync(path.join(pkgDir, 'package.json'), 'utf8')); } catch { continue; }
    const exp = pkg.exports || pkg.dsh || {};
    const clientEntry = (pkg.dsh && pkg.dsh.client) || (exp['./client'] && (exp['./client'].import || exp['./client'].default || exp['./client'])) || null;
    if (!clientEntry) continue;
    const f = path.join(pkgDir, typeof clientEntry === 'string' ? clientEntry : 'client.js');
    let size = 0; try { size = fs.statSync(f).size; } catch {}
    if (size) items.push({ name: `${scope}/${name}`, size });
  }
}
for (const name of fs.readdirSync(pluginsDir)) {
  const pkgDir = path.join(pluginsDir, name);
  if (!fs.statSync(pkgDir).isDirectory() || name.startsWith('.')) continue;
  let pkg; try { pkg = JSON.parse(fs.readFileSync(path.join(pkgDir, 'package.json'), 'utf8')); } catch { continue; }
  const exp = pkg.exports || {};
  const clientEntry = (pkg.dsh && pkg.dsh.client) || (exp['./client'] && (exp['./client'].import || exp['./client'].default || exp['./client'])) || null;
  if (!clientEntry) continue;
  const f = path.join(pkgDir, typeof clientEntry === 'string' ? clientEntry : 'client.js');
  let size = 0; try { size = fs.statSync(f).size; } catch {}
  if (size) items.push({ name, size });
}
items.sort((a, b) => b.size - a.size);
const total = items.reduce((a, i) => a + i.size, 0);
console.log(`\nclient plugin modules with a client entry: ${items.length}, total ${(total / 1048576).toFixed(2)} MB`);
for (const i of items.slice(0, 22)) console.log(`${(i.size / 1024).toFixed(0).padStart(6)} KB  ${i.name}`);
// 3) upstream CSS: backdrop-filter / transitions
let bf = 0, tr = 0, files = 0, bytes = 0;
const walk = (d) => { for (const n of fs.readdirSync(d)) { const p = path.join(d, n); let st; try { st = fs.statSync(p); } catch { continue; } if (st.isDirectory()) { if (n === 'node_modules' && !p.includes('@deepseek-ai')) continue; walk(p); } else if (n.endsWith('.css')) { const c = fs.readFileSync(p, 'utf8'); files++; bytes += c.length; bf += count(c, /backdrop-filter/g); tr += count(c, /transition\s*:/g); } } };
walk(path.join(pluginsDir, '@deepseek-ai'));
console.log(`\nupstream @deepseek-ai CSS: ${files} files, ${(bytes/1024).toFixed(0)} KB, backdrop-filter=${bf}, transition decls=${tr}`);
// 4) dsh-client-modules: batching logic
const cm = path.join(pluginsDir, '@deepseek-ai', 'dsh-client-modules');
const srcFiles = fs.readdirSync(path.join(cm, 'src')).filter((f) => f.endsWith('.ts'));
for (const f of srcFiles) { const c = fs.readFileSync(path.join(cm, 'src', f), 'utf8'); const lines = c.split('\n'); const hits = lines.map((l, i) => [i + 1, l]).filter(([, l]) => /batch|combo|Promise\.all|import\(|artifactRevision|immutable|max-age|limit|chunk|split/.test(l)); if (hits.length) { console.log(`\n--- dsh-client-modules/src/${f} (${lines.length} lines) ---`); for (const [i, l] of hits.slice(0, 40)) console.log(`${String(i).padStart(4)}: ${l.trim().slice(0, 150)}`); } }
