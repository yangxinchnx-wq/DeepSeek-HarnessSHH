// Accurate per-module attribution of raw .cpuprofile files from jank-probe.mjs.
// Module ranges are line numbers inside the served combo bundle (served-combo.js):
//   55–7668 dsh-harness-community (ours) | 7682–14969 dsh-superagent | 14972+ dsh-purge-community | rest upstream
// usage: node rebucket.mjs <cpuprofile> [topFns=22]
import fs from 'node:fs';
const [file, topArg] = process.argv.slice(2);
const topN = Number(topArg || 22);
const p = JSON.parse(fs.readFileSync(file, 'utf8'));
const byId = new Map(p.nodes.map((n) => [n.id, n]));
const parent = new Map();
for (const n of p.nodes) for (const c of n.children || []) parent.set(c, n.id);
const OUR = 'dsh-harness-community';
const moduleOf = (cf) => {
  const url = cf.url || '';
  const fn = cf.functionName || '';
  const line = (cf.lineNumber ?? -1) + 1;
  if (fn === '(idle)' || fn === '(program)' || fn === '(garbage collector)' || fn === '(root)') return fn;
  if (!url) {
    if (/^(getComputedStyle|getBoundingClientRect|getClientRects|querySelectorAll|querySelector|offsetHeight|offsetWidth|offsetTop|offsetLeft|scrollHeight|clientHeight|scrollTop|innerHTML|textContent|getElementsByClassName|scrollIntoView|setAttribute|getPropertyValue|setItem|getItem)/.test(fn)) return 'native DOM API (forced style/layout/storage)';
    return 'native/other';
  }
  const u = url.replace(/^https?:\/\/[^/]+/, '').split('?')[0];
  if (url.includes(OUR) && url.includes('/plugins/')) {
    if (line >= 55 && line <= 7668) return 'OURS dsh-harness-community';
    if (line >= 7682 && line <= 14969) return 'dsh-superagent';
    if (line >= 14972) return 'dsh-purge-community';
    return 'upstream (combo w/ ours)';
  }
  if (url.includes('/plugins/')) return 'upstream plugins (other combos)';
  if (/\/assets\/index-/.test(url)) return 'core web app index.js';
  if (/\/assets\/vendor-/.test(url)) return 'vendor.js';
  return 'other:' + u.slice(-40);
};
const self = new Map();
const incl = new Map();
const fns = new Map(); // module -> fn -> self ms
const ourIncl = new Map();
let total = 0;
for (let i = 0; i < p.samples.length; i++) {
  const dt = (p.timeDeltas[i] || 0) / 1000;
  if (dt <= 0) continue;
  total += dt;
  const n = byId.get(p.samples[i]);
  if (!n) continue;
  const mod = moduleOf(n.callFrame);
  self.set(mod, (self.get(mod) || 0) + dt);
  if (!fns.has(mod)) fns.set(mod, new Map());
  const cf = n.callFrame;
  const label = `${cf.functionName || '(anon)'}  L${(cf.lineNumber ?? -1) + 1}${(cf.columnNumber ?? 0) >= 0 ? ':' + cf.columnNumber : ''}`;
  const fm = fns.get(mod); fm.set(label, (fm.get(label) || 0) + dt);
  // inclusive per module (dedupe per sample per module)
  let id = p.samples[i];
  const seen = new Set();
  while (id !== undefined) {
    const nn = byId.get(id); if (!nn) break;
    const m2 = moduleOf(nn.callFrame);
    if (!seen.has(m2)) { seen.add(m2); incl.set(m2, (incl.get(m2) || 0) + dt); if (m2 === 'OURS dsh-harness-community') ourIncl.set(label2(nn), (ourIncl.get(label2(nn)) || 0) + dt); }
    id = parent.get(id);
  }
}
function label2(n) { const cf = n.callFrame; return `${cf.functionName || '(anon)'}  L${(cf.lineNumber ?? -1) + 1}`; }
const top = (m, n) => [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, n).map(([k, v]) => `  ${v.toFixed(1).padStart(7)}ms  ${k}`).join('\n');
const busy = total - (self.get('(idle)') || 0);
console.log(`${file}: sampled ${(total / 1000).toFixed(0)}ms, busy ${(busy / 1000).toFixed(0)}ms (${(busy / total * 100).toFixed(0)}%)`);
console.log('--- self time by module ---\n' + top(self, 14));
console.log('--- inclusive time by module (frames on stack) ---\n' + top(incl, 10));
for (const mod of ['OURS dsh-harness-community', 'dsh-superagent', 'dsh-purge-community', 'core web app index.js', 'native DOM API (forced style/layout/storage)']) {
  if (!fns.has(mod)) continue;
  console.log(`--- top functions in ${mod} ---\n` + top(fns.get(mod), topN));
}
console.log('--- OUR functions, inclusive (combo line; client.js line = L-54) ---\n' + top(ourIncl, topN));
