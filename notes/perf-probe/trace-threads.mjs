// Per-thread busy time from a raw trace ({traceEvents:[...]}): which threads of which process burn CPU.
// usage: node trace-threads.mjs <trace.json> [top=16]
import fs from 'node:fs';
const [file, topArg] = process.argv.slice(2);
const top = Number(topArg || 16);
const ev = JSON.parse(fs.readFileSync(file, 'utf8')).traceEvents;
const names = new Map(); // pid:tid -> thread name
const procNames = new Map(); // pid -> process name
for (const e of ev) {
  if (e.ph !== 'M') continue;
  if (e.name === 'thread_name') names.set(e.pid + ':' + e.tid, e.args?.name || '?');
  if (e.name === 'process_name') procNames.set(e.pid, e.args?.name || '?');
}
// busy = union of top-level task intervals per thread. Use MessageLoop::RunTask / ThreadControllerImpl::RunTask /
// "RunTask" / "ThreadControllerImpl::RunTask" when present, else every complete event as approximation.
const intervals = new Map(); // thread -> [start,end][]
const CONTAINERS = new Set(['MessageLoop::RunTask', 'ThreadControllerImpl::RunTask', 'RunTask', 'ThreadPool_RunTask', 'ThreadControllerImpl::RunTaskImpl', 'SingleThreadTaskRunner::RunTask', 'mojo::core::...']);
const hasContainer = new Map();
for (const e of ev) {
  if (e.ph !== 'X') continue;
  const k = e.pid + ':' + e.tid;
  if (CONTAINERS.has(e.name)) { hasContainer.set(k, true); }
}
for (const e of ev) {
  if (e.ph !== 'X' || !e.dur) continue;
  const k = e.pid + ':' + e.tid;
  if (hasContainer.get(k) && !CONTAINERS.has(e.name)) continue;
  if (e.name === 'TraceEvent') continue;
  if (!hasContainer.get(k) && !/RunTask|Fire|DoWork|Handle|Run/.test(e.name)) continue;
  if (!intervals.has(k)) intervals.set(k, []);
  intervals.get(k).push([e.ts, e.ts + e.dur]);
}
const busy = new Map();
let span = [Infinity, -Infinity];
for (const e of ev) { if (e.ts < span[0]) span[0] = e.ts; if (e.ts + (e.dur || 0) > span[1]) span[1] = e.ts + (e.dur || 0); }
for (const [k, list] of intervals) {
  list.sort((a, b) => a[0] - b[0]);
  let total = 0; let cs = null, ce = null;
  for (const [s, e2] of list) { if (cs === null) { cs = s; ce = e2; } else if (s <= ce) { ce = Math.max(ce, e2); } else { total += ce - cs; cs = s; ce = e2; } }
  if (cs !== null) total += ce - cs;
  busy.set(k, total);
}
const spanMs = (span[1] - span[0]) / 1000;
console.log(`trace span ${spanMs.toFixed(0)}ms`);
const rows = [...busy.entries()].sort((a, b) => b[1] - a[1]).slice(0, top);
for (const [k, us] of rows) {
  const [pid] = k.split(':');
  console.log(`  ${(us / 1000).toFixed(0).padStart(6)}ms  ${(us / 1000 / spanMs * 100).toFixed(1).padStart(5)}%  ${procNames.get(+pid) || 'pid' + pid}  ${names.get(k) || 'tid ' + k.split(':')[1]}`);
}
