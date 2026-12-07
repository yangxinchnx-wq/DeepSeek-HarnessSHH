// Find URL-less JS frames (code with no script URL: eval'd / injected / new Function)
// in a raw .cpuprofile and show who calls them and what they do.
// usage: node prof-nourl.mjs <file.cpuprofile> [topN=20]
import fs from 'node:fs';
const [file, topNs] = process.argv.slice(2);
const topN = Number(topNs || 20);
const p = JSON.parse(fs.readFileSync(file, 'utf8'));
const byId = new Map(p.nodes.map((n) => [n.id, n]));
const parent = new Map();
for (const n of p.nodes) for (const c of n.children || []) parent.set(c, n.id);
const label = (n) => {
  const cf = n.callFrame || {};
  const url = (cf.url || '').replace(/^https?:\/\/[^/]+/, '').split('?')[0];
  return `${cf.functionName || '(anon)'}@${url || '-'}:${(cf.lineNumber ?? -1) + 1}`;
};
const isNative = (n) => { const cf = n.callFrame || {}; return !cf.url && (cf.lineNumber ?? -1) <= 0; };
const noUrlJs = new Map();   // frame label -> inclusive ms
const callerOf = new Map();  // frame label -> caller label -> ms
const leafUnder = new Map(); // frame label -> leaf label -> ms
let total = 0;
for (let i = 0; i < p.samples.length; i++) {
  const dt = (p.timeDeltas[i] || 0) / 1000;
  if (dt <= 0) continue;
  total += dt;
  const stack = [];
  let id = p.samples[i];
  while (id !== undefined) { const n = byId.get(id); if (!n) break; stack.push(n); id = parent.get(id); }
  // deepest (closest to leaf) URL-less JS frame
  let hitIdx = -1;
  for (let k = stack.length - 1; k >= 0; k--) {
    const cf = stack[k].callFrame || {};
    if (!cf.url && (cf.lineNumber ?? -1) > 0 && !['(root)', '(program)', '(idle)', '(garbage collector)'].includes(cf.functionName)) { hitIdx = k; break; }
  }
  if (hitIdx < 0) continue;
  const h = label(stack[hitIdx]);
  noUrlJs.set(h, (noUrlJs.get(h) || 0) + dt);
  const caller = hitIdx + 1 < stack.length ? label(stack[hitIdx + 1]) : '(top)';
  callerOf.set(h, callerOf.get(h) || new Map());
  const cm = callerOf.get(h); cm.set(caller, (cm.get(caller) || 0) + dt);
  // leaf: first non-idle frame from the leaf side
  let leafLabel = '(idle/program)';
  for (let k = 0; k < stack.length; k++) { const fn = stack[k].callFrame?.functionName; if (fn && fn !== '(idle)' && fn !== '(program)' && fn !== '(root)') { leafLabel = label(stack[k]); break; } }
  leafUnder.set(h, leafUnder.get(h) || new Map());
  const lm = leafUnder.get(h); lm.set(leafLabel, (lm.get(leafLabel) || 0) + dt);
}
console.log(`total sampled ${total.toFixed(0)}ms; URL-less JS frames:`);
for (const [h, v] of [...noUrlJs.entries()].sort((a, b) => b[1] - a[1]).slice(0, topN)) {
  console.log(`\n${v.toFixed(1).padStart(8)}ms  ${h}`);
  console.log('   callers: ' + [...callerOf.get(h).entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k, x]) => `${x.toFixed(0)}ms ${k}`).join(' || '));
  console.log('   leaves : ' + [...leafUnder.get(h).entries()].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([k, x]) => `${x.toFixed(0)}ms ${k}`).join(' || '));
}
