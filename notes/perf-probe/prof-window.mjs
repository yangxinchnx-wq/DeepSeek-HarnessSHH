// Dump the JS stacks sampled inside a time window of a raw .cpuprofile.
// usage: node prof-window.mjs <file.cpuprofile> <t0_ms> <t1_ms> [topN=14]
import fs from 'node:fs';
const [file, t0s, t1s, topNs] = process.argv.slice(2);
const t0 = Number(t0s), t1 = Number(t1s), topN = Number(topNs || 14);
const p = JSON.parse(fs.readFileSync(file, 'utf8'));
const byId = new Map(p.nodes.map((n) => [n.id, n]));
const parent = new Map();
for (const n of p.nodes) for (const c of n.children || []) parent.set(c, n.id);
const label = (n) => {
  const cf = n.callFrame || {};
  const url = (cf.url || '').replace(/^https?:\/\/[^/]+/, '').split('?')[0];
  return `${cf.functionName || '(anon)'}@${url || '-'}:${(cf.lineNumber ?? -1) + 1}`;
};
// profile startTime is in microseconds (same clock as performance.now()*1000 for the renderer main thread)
let t = p.startTime / 1000;
const agg = new Map(); // stackKey -> us
const leaf = new Map();
let inWin = 0;
for (let i = 0; i < p.samples.length; i++) {
  const dt = (p.timeDeltas[i] || 0) / 1000;
  t += dt;
  if (t < t0 || t > t1) continue;
  inWin += dt;
  const stack = [];
  let id = p.samples[i];
  while (id !== undefined && stack.length < 14) { stack.push(label(byId.get(id))); id = parent.get(id); }
  // trim to the first non-(idle) frame from the leaf, and collapse the root
  const key = stack.slice(0, 9).join('\n      <- ');
  agg.set(key, (agg.get(key) || 0) + dt);
  const lf = stack[0];
  leaf.set(lf, (leaf.get(lf) || 0) + dt);
}
console.log(`window ${t0}-${t1}: ${inWin.toFixed(0)}ms sampled`);
console.log('--- leaf self time ---');
for (const [k, v] of [...leaf.entries()].sort((a, b) => b[1] - a[1]).slice(0, topN)) console.log(`  ${v.toFixed(1).padStart(8)}ms  ${k}`);
console.log('--- stacks (inclusive, collapsed) ---');
for (const [k, v] of [...agg.entries()].sort((a, b) => b[1] - a[1]).slice(0, topN)) console.log(`\n  ${v.toFixed(1).padStart(8)}ms  ${k}`);
