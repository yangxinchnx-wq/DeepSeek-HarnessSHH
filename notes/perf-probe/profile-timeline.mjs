// Timeline bucketing of the dsh cpu profile: CPU-busy µs per 500ms window since profile start.
import fs from 'node:fs'; import path from 'node:path';
const dir = path.join(process.cwd(), 'notes', 'perf-probe', 'prof');
const f = fs.readdirSync(dir).find((x) => x.endsWith('.cpuprofile'));
const prof = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
const idleNodes = new Set(prof.nodes.filter((n) => n.callFrame.functionName === '(idle)').map((n) => n.id));
const W = 500000; // µs
const busy = []; const idle = []; let t = 0;
for (let i = 0; i < prof.samples.length; i++) {
  const d = prof.timeDeltas[i] || 0; const b = Math.floor(t / W);
  busy[b] = (busy[b] || 0) + (idleNodes.has(prof.samples[i]) ? 0 : d); idle[b] = (idle[b] || 0) + (idleNodes.has(prof.samples[i]) ? d : 0); t += d;
}
console.log(`profile span ${(t / 1e6).toFixed(1)} s, ${prof.samples.length} samples`);
console.log('since-start  busy   idle   bar (busy %)');
for (let b = 0; b < busy.length; b++) { const bu = busy[b] || 0, id = idle[b] || 0; const pct = bu / (bu + id || 1); console.log(`${String((b * 0.5).toFixed(1)).padStart(7)}s ${String(Math.round(bu / 1000)).padStart(6)} ${String(Math.round(id / 1000)).padStart(6)}   ${'#'.repeat(Math.round(pct * 50))}`); }
