// Find the longest contiguous busy runs (non-idle samples) in a raw .cpuprofile and
// print what each run consists of. A busy run ≈ one long task / janky frame.
// usage: node prof-busy.mjs <file.cpuprofile> [minRunMs=40] [topRuns=8] [idleGapMs=2]
import fs from 'node:fs';
const [file, minArg, topArg, gapArg] = process.argv.slice(2);
const minRun = Number(minArg || 40), topRuns = Number(topArg || 8), idleGap = Number(gapArg || 2);
const p = JSON.parse(fs.readFileSync(file, 'utf8'));
const byId = new Map(p.nodes.map((n) => [n.id, n]));
const parent = new Map();
for (const n of p.nodes) for (const c of n.children || []) parent.set(c, n.id);
const label = (n) => {
  const cf = n.callFrame || {};
  const url = (cf.url || '').replace(/^https?:\/\/[^/]+/, '').split('?')[0];
  return `${cf.functionName || '(anon)'}@${url || '-'}:${(cf.lineNumber ?? -1) + 1}`;
};
const runs = [];
let cur = null;
let idleRun = 0;
let t = 0;
for (let i = 0; i < p.samples.length; i++) {
  const dt = (p.timeDeltas[i] || 0) / 1000;
  const n = byId.get(p.samples[i]);
  const fn = n?.callFrame?.functionName;
  const idle = fn === '(idle)';
  if (idle) { idleRun += dt; if (cur && idleRun > idleGap) { runs.push(cur); cur = null; } continue; }
  idleRun = 0;
  if (!cur) cur = { start: t, dur: 0, leaf: new Map(), frames: new Map() };
  cur.dur += dt;
  cur.leaf.set(label(n), (cur.leaf.get(label(n)) || 0) + dt);
  let id = p.samples[i];
  const seen = new Set();
  while (id !== undefined) {
    const nn = byId.get(id); if (!nn) break;
    const l = label(nn);
    if (!seen.has(l) && !['(root)', '(program)'].includes(nn.callFrame?.functionName)) { seen.add(l); cur.frames.set(l, (cur.frames.get(l) || 0) + dt); }
    id = parent.get(id);
  }
  t += dt;
}
if (cur) runs.push(cur);
const big = runs.filter((r) => r.dur >= minRun).sort((a, b) => b.dur - a.dur);
const total = runs.reduce((a, r) => a + r.dur, 0);
console.log(`busy runs >= ${minRun}ms: ${big.length} (of ${runs.length} runs, total busy ${total.toFixed(0)}ms); their sum = ${big.reduce((a, r) => a + r.dur, 0).toFixed(0)}ms`);
// aggregate leaf/frames across all big runs, weighted
const aggLeaf = new Map(); const aggFrames = new Map();
for (const r of big) {
  for (const [k, v] of r.leaf) aggLeaf.set(k, (aggLeaf.get(k) || 0) + v);
  for (const [k, v] of r.frames) aggFrames.set(k, (aggFrames.get(k) || 0) + v);
}
console.log('--- leaf self time inside big runs ---');
for (const [k, v] of [...aggLeaf.entries()].sort((a, b) => b[1] - a[1]).slice(0, 22)) console.log(`  ${v.toFixed(0).padStart(6)}ms  ${k}`);
console.log('--- inclusive time of frames inside big runs (who is on the stack) ---');
for (const [k, v] of [...aggFrames.entries()].sort((a, b) => b[1] - a[1]).slice(0, 40)) console.log(`  ${v.toFixed(0).padStart(6)}ms  ${k}`);
for (const r of big.slice(0, topRuns)) {
  console.log(`\nRUN @${r.start.toFixed(0)}ms  ${r.dur.toFixed(0)}ms`);
  console.log('  leaves: ' + [...r.leaf.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([k, v]) => `${v.toFixed(0)}ms ${k}`).join(' | '));
  console.log('  frames: ' + [...r.frames.entries()].sort((a, b) => b[1] - a[1]).slice(0, 14).map(([k, v]) => `${v.toFixed(0)}ms ${k}`).join(' | '));
}
