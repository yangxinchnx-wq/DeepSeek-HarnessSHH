// Runtime jank probe for the REAL Electron shell (launched with
//   electron.exe . --remote-debugging-port=9333) — attaches over CDP, so the
// measurement covers the production window: GPU compositing, title-bar overlay,
// theme observer, preload, the harness plugin, everything.
//
// Per scenario it records:
//   - rAF frame intervals (ms)            -> missed frames / stutter
//   - long tasks + long animation frames  -> who blocked the frame (script attribution)
//   - Performance.getMetrics deltas       -> Task/Script/Layout/RecalcStyle time, layout counts
//   - V8 CPU profile (self time)          -> top functions and per-bucket totals
//   - per-process CPU time (renderer / gpu / main / server / dsh) via proc-cpu.ps1
//
// usage: node notes/perf-probe/jank-probe.mjs            (no LLM call)
//        node notes/perf-probe/jank-probe.mjs --stream "prompt text"   (adds one real streaming scenario)
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const PORT = Number(process.env.CDP_PORT || 9333);
const OUT = process.env.PROBE_OUT || 'notes/perf-probe/jank-result.json';
const PROF_DIR = 'notes/perf-probe/prof';
const streamArgIdx = process.argv.indexOf('--stream');
const STREAM_PROMPT = streamArgIdx >= 0 ? (process.argv[streamArgIdx + 1] || '请不要调用任何工具，直接用中文写一段 300 字左右的短文，介绍什么是帧率。') : null;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------- CDP ----------
const targets = await (await fetch(`http://127.0.0.1:${PORT}/json`)).json();
const page = targets.find((t) => t.type === 'page' && /^http:\/\/127\.0\.0\.1:3000/.test(t.url));
if (!page) throw new Error('page target not found on port ' + PORT);
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = (e) => rej(new Error('ws error ' + e.message)); });
let seq = 0;
const pending = new Map();
ws.onmessage = (ev) => {
  const msg = JSON.parse(ev.data);
  if (msg.id && pending.has(msg.id)) {
    const { res, rej } = pending.get(msg.id);
    pending.delete(msg.id);
    if (msg.error) rej(new Error(JSON.stringify(msg.error))); else res(msg.result);
  }
};
const send = (method, params = {}) => new Promise((res, rej) => {
  const id = ++seq;
  pending.set(id, { res, rej });
  ws.send(JSON.stringify({ id, method, params }));
});
const evaluate = async (expression) => {
  const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) throw new Error('page exception: ' + (r.exceptionDetails.exception?.description || JSON.stringify(r.exceptionDetails)).slice(0, 600));
  return r.result.value;
};

await send('Page.enable');
await send('Runtime.enable');
if (process.argv.includes('--reload')) {
  process.stderr.write('[probe] reloading page to restore pristine state…\n');
  await send('Page.reload', { ignoreCache: false });
  for (let i = 0; i < 120; i++) {
    const ok = await evaluate(`!!(document.querySelector('header.wSkVaW_header') && document.querySelectorAll('.YDXeBa_sessionRow').length)`).catch(() => false);
    if (ok) break;
    await sleep(500);
  }
  await sleep(3000);
  process.stderr.write('[probe] reloaded\n');
}
await send('Performance.enable');
await send('Profiler.enable');
await send('Profiler.setSamplingInterval', { interval: 250 });

// ---------- in-page instrumentation ----------
const PAGE_HELPERS = `
window.__jankProbe = { frames: [], longTasks: [], loafs: [], events: [], marks: [] };
(() => {
  const P = window.__jankProbe;
  const loop = (t) => { P.frames.push(t); if (P.frames.length > 400000) P.frames.splice(0, 100000); requestAnimationFrame(loop); };
  requestAnimationFrame(loop);
  try {
    new PerformanceObserver((l) => { for (const e of l.getEntries()) P.longTasks.push([e.startTime, e.duration]); })
      .observe({ type: 'longtask', buffered: true });
  } catch (e) { P.longTaskErr = String(e); }
  try {
    new PerformanceObserver((l) => {
      for (const e of l.getEntries()) {
        P.loafs.push({
          s: e.startTime, d: e.duration, blk: e.blockingDuration,
          rs: e.renderStart, sl: e.styleAndLayoutStart,
          sc: (e.scripts || []).map((x) => ({
            u: String(x.sourceURL || '').replace(/^https?:\\/\\/[^/]+/, '').slice(-90),
            f: x.sourceFunctionName || '', inv: String(x.invoker || '').slice(0, 60), it: x.invokerType || '',
            d: x.duration, fl: x.forcedStyleAndLayoutDuration || 0, cp: x.sourceCharPosition,
          })),
        });
      }
    }).observe({ type: 'long-animation-frame', buffered: false });
  } catch (e) { P.loafErr = String(e); }
  try {
    new PerformanceObserver((l) => {
      for (const e of l.getEntries()) P.events.push({ n: e.name, s: e.startTime, ps: e.processingStart, pe: e.processingEnd, d: e.duration, t: e.target ? (e.target.tagName + (e.target.className && typeof e.target.className === 'string' ? '.' + e.target.className.split(' ').slice(0, 2).join('.') : '')) : '' });
    }).observe({ type: 'event', buffered: false, durationThreshold: 16 });
  } catch (e) { P.eventErr = String(e); }
  P.mark = (name) => { P.marks.push([name, performance.now()]); return P.marks.length; };
  P.visible = (el) => { if (!el) return false; const r = el.getBoundingClientRect(); const cs = getComputedStyle(el); return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none'; };
  P.raf = () => new Promise((r) => requestAnimationFrame(r));
  P.doubleRaf = async () => { await P.raf(); await P.raf(); };
  P.waitFor = async (fn, timeout = 8000) => { const t0 = performance.now(); while (performance.now() - t0 < timeout) { let v; try { v = fn(); } catch (e) { v = null; } if (v) return v; await P.raf(); } return null; };
  P.activeRow = () => document.querySelector('.YDXeBa_sessionRow[aria-current="true"], .YDXeBa_sessionRow[data-active="true"]') || null;
  P.rows = () => [...document.querySelectorAll('.YDXeBa_sessionRow')];
  P.scrollBody = () => [...document.querySelectorAll('[class*="wSkVaW_scrollBody"]')].filter((el) => el.clientHeight > 100).sort((a, b) => b.scrollHeight - a.scrollHeight)[0] || null;
  P.composer = () => {
    const cands = [...document.querySelectorAll('textarea, [contenteditable="true"]')].filter(P.visible);
    const main = document.querySelector('[class*="wSkVaW_composer"], [class*="uV2eYG_dock"], [class*="wSkVaW_composerSeat"]');
    return (main && [...main.querySelectorAll('textarea, [contenteditable="true"]')].find(P.visible)) || cands[cands.length - 1] || null;
  };
})();
`;
await evaluate(PAGE_HELPERS);

// ---------- helpers (node side) ----------
const procSnapshot = () => {
  try {
    const out = execFileSync('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', 'notes/perf-probe/proc-cpu.ps1'], { encoding: 'utf8' });
    const m = {};
    for (const line of out.split(/\r?\n/)) {
      const f = line.trim().split(/\s+/);
      if (f.length >= 4) m[f[0]] = { pid: +f[1], cpu: +f[2], ws: +f[3] };
    }
    return m;
  } catch (e) { return { error: String(e.message).slice(0, 200) }; }
};
const METRIC_KEYS = ['Timestamp', 'TaskDuration', 'ScriptDuration', 'LayoutDuration', 'RecalcStyleDuration', 'V8CompileDuration', 'LayoutCount', 'RecalcStyleCount', 'JSHeapUsedSize', 'Nodes', 'Documents', 'Frames'];
const metrics = async () => {
  const { metrics: list } = await send('Performance.getMetrics');
  const m = {};
  for (const x of list) if (METRIC_KEYS.includes(x.name)) m[x.name] = x.value;
  return m;
};
const bucketOf = (url, fn) => {
  const u = url || '';
  let b;
  if (fn === '(garbage collector)' || fn === '(program)' || fn === '(idle)' || fn === '(root)') b = fn;
  else if (u.includes('dsh-harness-community')) b = 'plugin:dsh-harness-community(ours)';
  else if (u.includes('dsh-purge-community')) b = 'plugin:dsh-purge-community';
  else if (u.includes('dsh-superagent')) b = 'plugin:dsh-superagent';
  else if (u.includes('/plugins/')) b = 'upstream-plugin:' + (u.split('/plugins/')[1] || '').split(/[/?]/)[0];
  else if (/\/(index|vendor|main|app)[-.][\w.]*\.js/.test(u)) b = 'core:' + u.split('/').pop().split('?')[0];
  else if (u === '') b = fn && /^(getComputedStyle|getBoundingClientRect|getClientRects|querySelectorAll|querySelector|offsetHeight|offsetWidth|offsetTop|scrollTop|innerHTML|textContent|getElementsByClassName)$/.test(fn) ? 'dom-forced-layout:' + fn : 'native:' + (fn || 'anonymous');
  else b = 'other:' + u.split('/').pop().split('?')[0].slice(0, 40);
  return b;
};
const aggregateProfile = (profile) => {
  const byId = new Map(profile.nodes.map((n) => [n.id, n]));
  const self = new Map(); // key -> us
  const buckets = new Map();
  const fnTotals = new Map();
  let total = 0;
  const { samples = [], timeDeltas = [] } = profile;
  for (let i = 0; i < samples.length; i++) {
    const dt = timeDeltas[i] || 0;
    if (dt <= 0) continue;
    total += dt;
    const n = byId.get(samples[i]);
    if (!n) continue;
    const cf = n.callFrame || {};
    const fn = cf.functionName || '(anonymous)';
    const url = cf.url || '';
    const b = bucketOf(url, fn);
    buckets.set(b, (buckets.get(b) || 0) + dt);
    // self time by function (name + url tail + line)
    const key = fn + ' @ ' + url.replace(/^https?:\/\/[^/]+/, '').split('?')[0].slice(-70) + ':' + ((cf.lineNumber ?? -1) + 1);
    self.set(key, (self.get(key) || 0) + dt);
    // inclusive time for our plugin functions (walk up to find plugin frames)
  }
  // inclusive ("total") time per function name for our plugin: sum dt over samples whose stack contains the fn
  const parentOf = new Map();
  for (const n of profile.nodes) for (const c of (n.children || [])) parentOf.set(c, n.id);
  const incl = new Map();
  const inclBuckets = new Map();
  for (let i = 0; i < samples.length; i++) {
    const dt = timeDeltas[i] || 0;
    if (dt <= 0) continue;
    let id = samples[i];
    const seenFn = new Set();
    const seenB = new Set();
    while (id !== undefined) {
      const n = byId.get(id);
      if (!n) break;
      const cf = n.callFrame || {};
      const fn = cf.functionName || '(anonymous)';
      const url = cf.url || '';
      const b = bucketOf(url, fn);
      if (b.startsWith('plugin:dsh-harness-community')) {
        const key = fn + ' @ ' + url.replace(/^https?:\/\/[^/]+/, '').split('?')[0].slice(-50) + ':' + ((cf.lineNumber ?? -1) + 1);
        if (!seenFn.has(key)) { incl.set(key, (incl.get(key) || 0) + dt); seenFn.add(key); }
      }
      if (b.startsWith('plugin:') || b.startsWith('upstream-plugin:')) {
        if (!seenB.has(b)) { inclBuckets.set(b, (inclBuckets.get(b) || 0) + dt); seenB.add(b); }
      }
      id = parentOf.get(id);
    }
  }
  const top = (m, n = 40) => [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, n).map(([k, v]) => [k, +(v / 1000).toFixed(1)]);
  return {
    sampledMs: +(total / 1000).toFixed(0),
    selfByBucketMs: top(buckets, 60),
    inclusiveByPluginBucketMs: top(inclBuckets, 60),
    topSelfFunctionsMs: top(self, 45),
    pluginInclusiveFunctionsMs: top(incl, 40),
  };
};
const framesBetween = (frames, t0, t1) => frames.filter((t) => t >= t0 && t <= t1);
const frameStats = (frames) => {
  const d = [];
  for (let i = 1; i < frames.length; i++) d.push(frames[i] - frames[i - 1]);
  if (!d.length) return { frames: 0 };
  const s = [...d].sort((a, b) => a - b);
  const q = (p) => +s[Math.min(s.length - 1, Math.floor(s.length * p))].toFixed(1);
  return {
    frames: d.length,
    fps: +(d.length / (d.reduce((a, b) => a + b, 0) / 1000)).toFixed(1),
    med: q(0.5), p90: q(0.9), p95: q(0.95), max: +s[s.length - 1].toFixed(1),
    over25: d.filter((x) => x > 25).length, over34: d.filter((x) => x > 34).length, over50: d.filter((x) => x > 50).length, over100: d.filter((x) => x > 100).length,
    worst10: s.slice(-10).map((x) => +x.toFixed(0)).join(','),
  };
};
const loafSummary = (loafs, t0, t1) => {
  const L = loafs.filter((l) => l.s >= t0 && l.s <= t1);
  const agg = new Map();
  for (const l of L) for (const s of l.sc) {
    const key = (s.f || '(anon)') + ' ' + s.u + (s.inv ? ' <- ' + s.inv : '');
    agg.set(key, (agg.get(key) || 0) + s.d);
  }
  return {
    count: L.length,
    totalMs: +(L.reduce((a, l) => a + l.d, 0)).toFixed(0),
    blockingMs: +(L.reduce((a, l) => a + (l.blk || 0), 0)).toFixed(0),
    forcedLayoutMs: +(L.reduce((a, l) => a + l.sc.reduce((x, y) => x + (y.fl || 0), 0), 0)).toFixed(1),
    worst: L.sort((a, b) => b.d - a.d).slice(0, 6).map((l) => ({ at: +l.s.toFixed(0), ms: +l.d.toFixed(0), scripts: l.sc.sort((x, y) => y.d - x.d).slice(0, 3).map((s) => `${(s.f || '(anon)')} ${s.u.slice(-40)} ${s.d.toFixed(0)}ms${s.fl ? ' fl' + s.fl.toFixed(0) : ''}`) })),
    byScriptMs: [...agg.entries()].sort((a, b) => b[1] - a[1]).slice(0, 15).map(([k, v]) => [k.slice(0, 160), +v.toFixed(1)]),
  };
};
const metricDelta = (a, b) => {
  const o = {};
  for (const k of METRIC_KEYS) if (k !== 'Timestamp' && typeof a[k] === 'number') o[k] = +(b[k] - a[k]).toFixed(k.includes('Count') || k === 'Nodes' || k === 'Frames' || k === 'Documents' ? 0 : 4);
  o.wallMs = +((b.Timestamp - a.Timestamp) * 1000).toFixed(0);
  return o;
};
const procDelta = (a, b) => {
  const o = {};
  if (a.error || b.error) return { error: a.error || b.error };
  for (const k of Object.keys(b)) if (a[k]) o[k] = { cpuMs: +((b[k].cpu - a[k].cpu) * 1000).toFixed(0), wsMB: b[k].ws };
  return o;
};

const result = { startedAt: new Date().toISOString(), url: page.url, scenarios: {} };
const runScenario = async (name, fn, { profile = true } = {}) => {
  process.stderr.write(`[probe] ${name} …\n`);
  await evaluate(`window.__jankProbe.mark(${JSON.stringify(name + ':start')})`);
  const m0 = await metrics();
  const p0 = procSnapshot();
  if (profile) await send('Profiler.start');
  const t0 = await evaluate('performance.now()');
  const extra = (await fn()) || {};
  const t1 = await evaluate('performance.now()');
  let prof = null;
  if (profile) {
    const { profile: p } = await send('Profiler.stop');
    fs.mkdirSync(PROF_DIR, { recursive: true });
    prof = aggregateProfile(p);
    prof.rawFile = path.join(PROF_DIR, `jank-${name}.cpuprofile`).replace(/\\/g, '/');
    fs.writeFileSync(prof.rawFile, JSON.stringify(p));
  }
  await evaluate(`window.__jankProbe.mark(${JSON.stringify(name + ':end')})`);
  await sleep(120);
  const m1 = await metrics();
  const p1 = procSnapshot();
  const frames = await evaluate('window.__jankProbe.frames');
  const loafs = await evaluate('window.__jankProbe.loafs');
  const longTasks = await evaluate('window.__jankProbe.longTasks');
  const events = await evaluate('window.__jankProbe.events');
  const lt = longTasks.filter(([s]) => s >= t0 && s <= t1);
  const ev = events.filter((e) => e.s >= t0 && e.s <= t1);
  const scenario = {
    wallMs: +(t1 - t0).toFixed(0),
    frames: frameStats(framesBetween(frames, t0, t1)),
    longTasks: { count: lt.length, totalMs: +lt.reduce((a, [, d]) => a + d, 0).toFixed(0), worst: lt.sort((a, b) => b[1] - a[1]).slice(0, 5).map(([s, d]) => [+s.toFixed(0), +d.toFixed(0)]) },
    loafs: loafSummary(loafs, t0, t1),
    events: ev.slice(0, 60).map((e) => ({ n: e.n, inputDelay: +(e.ps - e.s).toFixed(1), processing: +(e.pe - e.ps).toFixed(1), total: +e.d.toFixed(1), t: e.t })),
    metrics: metricDelta(m0, m1),
    procs: procDelta(p0, p1),
    ...extra,
  };
  if (prof) scenario.profile = prof;
  result.scenarios[name] = scenario;
  process.stderr.write(`[probe] ${name} done: ${scenario.wallMs}ms, frames ${scenario.frames.frames}, over34=${scenario.frames.over34}, task=${scenario.metrics.TaskDuration}s\n`);
  return scenario;
};

// ---------- page action helpers ----------
const rowsInfo = await evaluate(`(() => ({ count: window.__jankProbe.rows().length, header: !!document.querySelector('header.wSkVaW_header'), theme: document.body.getAttribute('data-dsh-theme-id'), viewport: [innerWidth, innerHeight], dpr: devicePixelRatio, nodes: document.getElementsByTagName('*').length, title: document.title, composer: (() => { const c = window.__jankProbe.composer(); return c ? c.tagName + (c.getAttribute('contenteditable') ? '[contenteditable]' : '') : null; })() }))()`);
result.env = rowsInfo;
process.stderr.write('[probe] env ' + JSON.stringify(rowsInfo) + '\n');
const rectOf = (expr) => evaluate(`(() => { const el = ${expr}; if (!el) return null; const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height }; })()`);
const mouse = (type, x, y, extra = {}) => send('Input.dispatchMouseEvent', { type, x, y, button: 'none', pointerType: 'mouse', ...extra });
const wheel = async (x, y, deltaY, times, gapMs) => {
  for (let i = 0; i < times; i++) { await mouse('mouseWheel', x, y, { deltaX: 0, deltaY }); await sleep(gapMs); }
};

const onlyStream = process.argv.includes('--only-stream');
// 0. idle
if (!onlyStream) {
await sleep(1500);
await runScenario('idle', async () => { await sleep(6000); return {}; });

// 1. survey sessions: click each row, record content height + switch latency
const survey = await evaluate(`(async () => {
  const P = window.__jankProbe;
  const out = [];
  const rows = P.rows();
  for (let i = 0; i < Math.min(rows.length, 14); i++) {
    const row = P.rows()[i]; if (!row) break;
    const before = P.rows().map((r) => r.getAttribute('class'));
    const t0 = performance.now();
    row.click();
    const acked = await P.waitFor(() => P.rows().some((r, j) => r.getAttribute('class') !== before[j]), 4000);
    const t1 = performance.now();
    await P.doubleRaf(); const t2 = performance.now();
    await new Promise((r) => setTimeout(r, 450));
    const sb = P.scrollBody();
    out.push({ i, title: (row.textContent || '').trim().slice(0, 30), ack: acked ? +(t1 - t0).toFixed(0) : -1, paint: +(t2 - t0).toFixed(0), scrollH: sb ? sb.scrollHeight : 0, nodes: document.getElementsByTagName('*').length });
  }
  return out;
})()`);
result.sessionSurvey = survey;
process.stderr.write('[probe] survey ' + JSON.stringify(survey) + '\n');

// 2. scroll on the longest session
const best = survey.reduce((a, b) => (b.scrollH > (a?.scrollH || 0) ? b : a), null);
if (best) {
  await evaluate(`(() => { const r = window.__jankProbe.rows()[${best.i}]; if (r) r.click(); })()`);
  await sleep(1200);
}
await runScenario('scroll', async () => {
  const r = await rectOf(`window.__jankProbe.scrollBody()`);
  if (!r) return { skipped: 'no scroll body' };
  const info = await evaluate(`(() => { const sb = window.__jankProbe.scrollBody(); return { scrollH: sb.scrollHeight, clientH: sb.clientHeight, nodes: document.getElementsByTagName('*').length, textLen: (sb.textContent || '').length }; })()`);
  if (info.scrollH <= info.clientH + 40) return { skipped: 'not scrollable', info };
  await wheel(r.x, r.y, 160, 45, 16);
  await sleep(400);
  await wheel(r.x, r.y, -160, 45, 16);
  await sleep(300);
  return { info };
});

// 3. session switching (3 rounds)
await runScenario('switch', async () => {
  const n = Math.min(survey.length, 6);
  if (n < 2) return { skipped: 'need >=2 sessions' };
  return { ack: await evaluate(`(async () => {
    const P = window.__jankProbe; const ack = []; const paint = [];
    for (let k = 0; k < 3; k++) {
      for (let i = 0; i < ${n}; i++) {
        const row = P.rows()[i]; if (!row) continue;
        const before = P.rows().map((r) => r.getAttribute('class'));
        const t0 = performance.now(); row.click();
        const ok = await P.waitFor(() => P.rows().some((r, j) => r.getAttribute('class') !== before[j]), 4000);
        const t1 = performance.now(); await P.doubleRaf(); const t2 = performance.now();
        ack.push(ok ? +(t1 - t0).toFixed(0) : -1); paint.push(+(t2 - t0).toFixed(0));
        await new Promise((r) => setTimeout(r, 350));
      }
    }
    return { ack, paint };
  })()`) };
});

// 4. typing into the composer (synthetic key events via CDP = real input pipeline)
await runScenario('typing', async () => {
  const focused = await evaluate(`(() => { const c = window.__jankProbe.composer(); if (!c) return false; c.focus(); return document.activeElement === c; })()`);
  if (!focused) return { skipped: 'composer not focusable' };
  const text = 'perf probe: the quick brown fox jumps over the lazy dog 0123456789';
  const keyMs = [];
  let tPrev = Date.now();
  for (const ch of text) {
    await send('Input.dispatchKeyEvent', { type: 'keyDown', text: ch, key: ch, unmodifiedText: ch });
    await send('Input.dispatchKeyEvent', { type: 'keyUp', key: ch });
    await sleep(45);
    keyMs.push(Date.now() - tPrev); tPrev = Date.now();
  }
  const value = await evaluate(`(() => { const c = window.__jankProbe.composer(); return c ? (c.value ?? c.textContent ?? '').length : -1; })()`);
  // clear what we typed without sending
  await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'a', code: 'KeyA', modifiers: 2, windowsVirtualKeyCode: 65 });
  await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'a', code: 'KeyA', modifiers: 2, windowsVirtualKeyCode: 65 });
  await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Backspace', code: 'Backspace', windowsVirtualKeyCode: 8 });
  await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Backspace', code: 'Backspace', windowsVirtualKeyCode: 8 });
  await sleep(300);
  const after = await evaluate(`(() => { const c = window.__jankProbe.composer(); return c ? (c.value ?? c.textContent ?? '').length : -1; })()`);
  return { typedChars: text.length, composerLenAfterTyping: value, composerLenAfterClear: after, avgKeyRoundTripMs: +(keyMs.reduce((a, b) => a + b, 0) / keyMs.length).toFixed(0) };
});

// 5. hover sweep over sidebar rows + tab bar
await runScenario('hover', async () => {
  const pts = await evaluate(`(() => { const P = window.__jankProbe; const out = []; for (const r of P.rows().slice(0, 12)) { const b = r.getBoundingClientRect(); if (b.width) out.push([b.left + b.width / 2, b.top + b.height / 2]); } const tabs = document.querySelectorAll('.wSkVaW_browserTab'); for (const t of tabs) { const b = t.getBoundingClientRect(); if (b.width) out.push([b.left + b.width / 2, b.top + b.height / 2]); } return out; })()`);
  if (!pts.length) return { skipped: 'nothing to hover' };
  let x = pts[0][0], y = pts[0][1];
  await mouse('mouseMoved', x, y);
  for (const [px, py] of pts) {
    for (let s = 1; s <= 4; s++) { await mouse('mouseMoved', x + ((px - x) * s) / 4, y + ((py - y) * s) / 4); await sleep(12); }
    x = px; y = py; await sleep(60);
  }
  return { points: pts.length };
});

// 6. open settings -> plugins tab -> close
await runScenario('settings', async () => {
  const r = await evaluate(`(async () => {
    const P = window.__jankProbe; const t0 = performance.now();
    const more = [...document.querySelectorAll('nav button')].find((b) => (b.textContent || '').trim() === '更多' || (b.getAttribute('aria-label') || '').trim() === '更多');
    if (!more) return { skipped: 'no 更多' };
    more.click();
    const item = await P.waitFor(() => [...document.querySelectorAll('[role="menuitem"], [role="menu"] button')].find((el) => /设置|Settings/.test(el.textContent || '')));
    if (!item) return { skipped: 'no settings item' };
    item.click();
    const ov = await P.waitFor(() => document.querySelector('.VOzbGW_overlay, [data-shortcut-modal="settings"]'));
    await P.doubleRaf(); const t1 = performance.now();
    await new Promise((r) => setTimeout(r, 600));
    const plug = await P.waitFor(() => [...document.querySelectorAll('[role="tab"], [role="link"], [role="button"], [role="menuitem"], nav *, aside *')].find((el) => el.children.length < 4 && /内置插件/.test((el.textContent || '').trim())));
    const t2 = performance.now();
    if (plug) plug.click();
    await new Promise((r) => setTimeout(r, 1500));
    const t3 = performance.now();
    const nodesInOverlay = (document.querySelector('.VOzbGW_overlay') || document.body).getElementsByTagName('*').length;
    return { openMs: +(t1 - t0).toFixed(0), pluginsTabFound: !!plug, pluginsWaitMs: +(t2 - t1).toFixed(0), afterPluginsMs: +(t3 - t2).toFixed(0), nodesInOverlay };
  })()`);
  await sleep(500);
  await evaluate(`(async () => { for (let i = 0; i < 3; i++) { document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true })); window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true })); await new Promise((r) => setTimeout(r, 150)); } const ov = document.querySelector('.VOzbGW_overlay'); if (ov) { const x = [...ov.querySelectorAll('button')].find((b) => /close|关闭/i.test(b.getAttribute('aria-label') || '')); if (x) x.click(); } await new Promise((r) => setTimeout(r, 400)); return !document.querySelector('.VOzbGW_overlay'); })()`);
  return r;
});
} // end !onlyStream

// 7. optional real streaming scenario
if (STREAM_PROMPT) {
  await runScenario('stream', async () => {
    const newTab = await evaluate(`(async () => { const b = document.querySelector('button.hHd-Xa_newSession') || [...document.querySelectorAll('button')].find((x) => (x.getAttribute('aria-label') || '').trim() === '新建会话' || (x.textContent || '').trim() === '新会话'); if (b) { b.click(); await new Promise((r) => setTimeout(r, 1500)); return true; } return false; })()`);
    const focused = await evaluate(`(() => { const c = window.__jankProbe.composer(); if (!c) return false; c.focus(); return document.activeElement === c; })()`);
    if (!focused) return { skipped: 'composer not focusable', newTab };
    await send('Input.insertText', { text: STREAM_PROMPT });
    await sleep(200);
    await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, text: '\r' });
    await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 });
    const samples = [];
    let prevLen = -1; let growing = 0; let stable = 0; let grew = false;
    for (let i = 0; i < 45; i++) {
      await sleep(400);
      const st = await evaluate(`(() => { const sb = window.__jankProbe.scrollBody(); const len = sb ? (sb.textContent || '').length : 0; return { len, nodes: document.getElementsByTagName('*').length }; })()`);
      if (st.len !== prevLen) { growing++; stable = 0; if (growing > 2) grew = true; } else stable++;
      prevLen = st.len;
      samples.push(st);
      if (grew && stable >= 5) break;
    }
    return { newTab, growingSamples: growing, firstLen: samples[0]?.len, lastLen: samples[samples.length - 1]?.len, lastNodes: samples[samples.length - 1]?.nodes, waitedMs: samples.length * 400 };
  }, { profile: true });
  // 7b. scroll through the freshly streamed answer
  await runScenario('scroll-after-stream', async () => {
    const r = await rectOf(`window.__jankProbe.scrollBody()`);
    if (!r) return { skipped: 'no scroll body' };
    const info = await evaluate(`(() => { const sb = window.__jankProbe.scrollBody(); return { scrollH: sb.scrollHeight, clientH: sb.clientHeight, nodes: document.getElementsByTagName('*').length, textLen: (sb.textContent || '').length }; })()`);
    if (info.scrollH <= info.clientH + 40) return { skipped: 'not scrollable', info };
    await wheel(r.x, r.y, 160, 30, 16);
    await sleep(400);
    await wheel(r.x, r.y, -160, 30, 16);
    await sleep(300);
    return { info };
  });
}

result.finishedAt = new Date().toISOString();
fs.writeFileSync(OUT, JSON.stringify(result, null, 2));

// ---------- console summary ----------
const fmtSc = (name, s) => {
  if (!s) return '';
  const f = s.frames; const m = s.metrics; const lt = s.longTasks; const lo = s.loafs;
  const procs = s.procs && !s.procs.error ? Object.entries(s.procs).map(([k, v]) => `${k}=${v.cpuMs}ms`).join(' ') : '';
  return [
    `## ${name}  wall=${s.wallMs}ms ${s.skipped ? 'SKIPPED: ' + s.skipped : ''}`,
    `frames=${f.frames} fps=${f.fps} med=${f.med} p95=${f.p95} max=${f.max} | >25ms=${f.over25} >34=${f.over34} >50=${f.over50} >100=${f.over100} worst=${f.worst10}`,
    `main-thread: Task=${m.TaskDuration}s Script=${m.ScriptDuration}s Layout=${m.LayoutDuration}s(${m.LayoutCount}) RecalcStyle=${m.RecalcStyleDuration}s(${m.RecalcStyleCount}) compile=${m.V8CompileDuration}s heap=${(m.JSHeapUsedSize / 1048576).toFixed(1)}MB nodes=${m.Nodes}`,
    `longTasks=${lt.count} total=${lt.totalMs}ms | LoAF=${lo.count} blocking=${lo.blockingMs}ms forcedLayout=${lo.forcedLayoutMs}ms`,
    `procs: ${procs}`,
    s.profile ? `CPU self by bucket (ms of ${s.profile.sampledMs}): ` + s.profile.selfByBucketMs.slice(0, 14).map(([k, v]) => `${k}=${v}`).join(', ') : '',
    s.profile ? `plugin inclusive: ` + s.profile.inclusiveByPluginBucketMs.slice(0, 6).map(([k, v]) => `${k}=${v}`).join(', ') : '',
  ].join('\n');
};
console.log('ENV ' + JSON.stringify(result.env));
console.log('SURVEY ' + JSON.stringify(result.sessionSurvey));
for (const [k, v] of Object.entries(result.scenarios)) console.log(fmtSc(k, v));
console.log('saved ' + OUT);
ws.close();
process.exit(0);
