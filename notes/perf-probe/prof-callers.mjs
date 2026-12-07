// For a raw .cpuprofile: list the heaviest self-time nodes with their caller chain,
// so native hotspots (querySelector, getBoundingClientRect, setTimeout handlers…) can be
// attributed to the JS that invoked them.
// usage: node prof-callers.mjs <file.cpuprofile> [minSelfMs=15] [maxRows=40] [filter]
import fs from 'node:fs';
const [file, minArg, maxArg, filter] = process.argv.slice(2);
const minMs = Number(minArg || 15);
const maxRows = Number(maxArg || 40);
const p = JSON.parse(fs.readFileSync(file, 'utf8'));
const byId = new Map(p.nodes.map((n) => [n.id, n]));
const parent = new Map();
for (const n of p.nodes) for (const c of n.children || []) parent.set(c, n.id);
const self = new Map();
const incl = new Map();
for (let i = 0; i < p.samples.length; i++) {
  const dt = p.timeDeltas[i] || 0;
  if (dt <= 0) continue;
  self.set(p.samples[i], (self.get(p.samples[i]) || 0) + dt);
  let id = p.samples[i];
  const seen = new Set();
  while (id !== undefined && !seen.has(id)) { seen.add(id); incl.set(id, (incl.get(id) || 0) + dt); id = parent.get(id); }
}
const label = (n) => {
  const cf = n.callFrame || {};
  const url = (cf.url || '').replace(/^https?:\/\/[^/]+/, '').split('?')[0];
  return `${cf.functionName || '(anon)'} @ ${url || '(no url)'}:${(cf.lineNumber ?? -1) + 1}`;
};
const chain = (id, depth = 6) => {
  const out = [];
  let cur = parent.get(id);
  while (cur !== undefined && out.length < depth) { out.push(label(byId.get(cur))); cur = parent.get(cur); }
  return out;
};
const rows = [...self.entries()]
  .map(([id, us]) => ({ id, ms: us / 1000, node: byId.get(id) }))
  .filter((r) => r.node && r.ms >= minMs && (!filter || label(r.node).includes(filter)))
  .sort((a, b) => b.ms - a.ms)
  .slice(0, maxRows);
for (const r of rows) {
  console.log(`\nself=${r.ms.toFixed(1)}ms incl=${((incl.get(r.id) || 0) / 1000).toFixed(1)}ms  ${label(r.node)}`);
  const c = chain(r.id);
  if (c.length) console.log('   <- ' + c.join('\n   <- '));
}
