// Summarize what a given process/thread did in a raw trace ({traceEvents:[...]}).
// usage: node trace-thread-events.mjs <trace.json> <threadNameSubstring,e.g. CrGpuMain> [top=30]
import fs from 'node:fs';
const [file, threadFilter, topArg] = process.argv.slice(2);
const top = Number(topArg || 30);
const ev = JSON.parse(fs.readFileSync(file, 'utf8')).traceEvents;
const names = new Map();
const procNames = new Map();
for (const e of ev) {
  if (e.ph !== 'M') continue;
  if (e.name === 'thread_name') names.set(e.pid + ':' + e.tid, e.args?.name || '?');
  if (e.name === 'process_name') procNames.set(e.pid, e.args?.name || '?');
}
const threads = [...names.entries()].filter(([k, n]) => n.includes(threadFilter));
const byThread = new Map();
for (const e of ev) {
  if (e.ph !== 'X' || !e.dur) continue;
  const k = e.pid + ':' + e.tid;
  if (!names.get(k)?.includes(threadFilter)) continue;
  if (!byThread.has(k)) byThread.set(k, new Map());
  const m = byThread.get(k);
  const key = e.name;
  const cur = m.get(key) || { dur: 0, count: 0 };
  cur.dur += e.dur; cur.count += 1;
  m.set(key, cur);
}
for (const [k, m] of byThread) {
  const [pid] = k.split(':');
  console.log(`\n== ${procNames.get(+pid) || 'pid' + pid} / ${names.get(k)}`);
  for (const [name, v] of [...m.entries()].sort((a, b) => b[1].dur - a[1].dur).slice(0, top)) console.log(`  ${(v.dur / 1000).toFixed(1).padStart(8)}ms x${String(v.count).padStart(5)}  ${name}`);
}
