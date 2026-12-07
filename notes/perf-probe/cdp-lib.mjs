// Minimal CDP client over WebSocket for the live shell page (Electron --remote-debugging-port).
export async function connectPage(port = Number(process.env.CDP_PORT || 9333), urlRe = /^http:\/\/127\.0\.0\.1:3000/) {
  const targets = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
  const page = targets.find((t) => t.type === 'page' && urlRe.test(t.url));
  if (!page) throw new Error('page target not found on port ' + port);
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = (e) => rej(new Error('ws error ' + e.message)); });
  let seq = 0;
  const pending = new Map();
  const listeners = [];
  ws.onmessage = (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id && pending.has(msg.id)) {
      const { res, rej } = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) rej(new Error(JSON.stringify(msg.error))); else res(msg.result);
    } else if (msg.method) {
      for (const l of listeners) l(msg);
    }
  };
  const send = (method, params = {}) => new Promise((res, rej) => {
    const id = ++seq;
    pending.set(id, { res, rej });
    ws.send(JSON.stringify({ id, method, params }));
  });
  const on = (fn) => listeners.push(fn);
  const evaluate = async (expression) => {
    const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error('page exception: ' + (r.exceptionDetails.exception?.description || JSON.stringify(r.exceptionDetails)).slice(0, 600));
    return r.result.value;
  };
  const close = () => ws.close();
  return { page, send, on, evaluate, close };
}

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Trace one scenario: start tracing, run `fn`, stop, collect, analyze.
const TRACE_CATEGORIES = [
  'devtools.timeline', 'disabled-by-default-devtools.timeline', 'disabled-by-default-devtools.timeline.frame',
  'disabled-by-default-devtools.timeline.invalidationTracking', 'blink', 'cc', 'toplevel', 'v8.execute',
  'blink.user_timing', 'latencyInfo', 'benchmark', 'disabled-by-default-devtools.timeline.stack',
];
export async function traceScenario(cdp, fn, { categories = TRACE_CATEGORIES } = {}) {
  const chunks = [];
  const done = new Promise((resolve) => cdp.on((m) => {
    if (m.method === 'Tracing.dataCollected') chunks.push(...(m.params.value || []));
    else if (m.method === 'Tracing.tracingComplete') resolve();
  }));
  await cdp.send('Tracing.start', { traceConfig: { includedCategories: categories, recordMode: 'recordContinuously' } });
  await sleep(200);
  const t0 = await cdp.evaluate('performance.now()');
  const extra = (await fn()) || {};
  const t1 = await cdp.evaluate('performance.now()');
  await sleep(250);
  await cdp.send('Tracing.end');
  await done;
  return { events: chunks, t0, t1, extra };
}

// Summarize renderer-main-thread complete events.
export function summarizeTrace(events, { minBig = 20, top = 40 } = {}) {
  // find renderer main threads: pid with thread_name CrRendererMain
  const mainThreads = new Set();
  for (const e of events) if (e.ph === 'M' && e.name === 'thread_name' && e.args?.name === 'CrRendererMain') mainThreads.add(e.pid + ':' + e.tid);
  const byName = new Map();
  const big = [];
  const paintInvalidations = new Map();
  const counts = new Map();
  let span = [Infinity, -Infinity];
  for (const e of events) {
    if (e.ph !== 'X') continue;
    const key = e.pid + ':' + e.tid;
    if (e.ts < span[0]) span[0] = e.ts;
    if (e.ts + (e.dur || 0) > span[1]) span[1] = e.ts + (e.dur || 0);
    if (e.name === 'PaintInvalidationTracking' || e.name === 'InvalidateLayout' || e.name === 'ScrollInvalidationTracking') {
      const a = e.args?.data || {};
      const k = `${e.name} reason=${a.reason || ''} node=${(a.nodeName || '')}${a.nodeId ? '#' + a.nodeId : ''}`;
      paintInvalidations.set(k, (paintInvalidations.get(k) || 0) + 1);
    }
    if (!mainThreads.has(key)) continue;
    if (e.name === 'MessageLoop::RunTask' || e.name === 'ThreadControllerImpl::RunTask' || e.name === 'RunTask' || e.name === 'ExecuteKnownFullTask') continue; // containers
    byName.set(e.name, (byName.get(e.name) || 0) + (e.dur || 0));
    counts.set(e.name, (counts.get(e.name) || 0) + 1);
    if ((e.dur || 0) >= minBig * 1000) big.push(e);
  }
  const topNames = [...byName.entries()].sort((a, b) => b[1] - a[1]).slice(0, top).map(([k, v]) => ({ name: k, ms: +(v / 1000).toFixed(1), count: counts.get(k) }));
  big.sort((a, b) => b.dur - a.dur);
  return {
    mainThreads: [...mainThreads],
    spanMs: span[0] === Infinity ? 0 : +((span[1] - span[0]) / 1000).toFixed(0),
    topLevelByName: topNames,
    bigEvents: big.slice(0, 25).map((e) => ({ name: e.name, ms: +(e.dur / 1000).toFixed(1), at: +((e.ts - span[0]) / 1000).toFixed(0), args: JSON.stringify(e.args || {}).slice(0, 220) })),
    invalidations: [...paintInvalidations.entries()].sort((a, b) => b[1] - a[1]).slice(0, 15),
  };
}

// Frame-level stats from the trace: BenchmarkInstrumentation::RendererMain::Frame / vsync
export function framesFromTrace(events) {
  // Use "BenchmarkInstrumentation::RendererMainImplThreadRenderingStats" isn't reliable; use FireAnimationFrame + Commit
  const commits = events.filter((e) => e.ph === 'X' && e.name === 'Commit').map((e) => e.ts).sort((a, b) => a - b);
  const d = [];
  for (let i = 1; i < commits.length; i++) d.push((commits[i] - commits[i - 1]) / 1000);
  return { commits: commits.length, over34: d.filter((x) => x > 34).length };
}
