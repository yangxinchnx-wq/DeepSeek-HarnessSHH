// Spawn dsh web under --cpu-prof on an isolated home, wait for graceful exit, then summarize the profile.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
const repo = process.cwd();
const home = path.join(os.tmpdir(), 'dsh-probe-home');
const profDir = path.join(repo, 'notes', 'perf-probe', 'prof');
fs.rmSync(profDir, { recursive: true, force: true }); fs.mkdirSync(profDir, { recursive: true });
const t0 = performance.now();
const r = spawnSync(process.execPath, ['--cpu-prof', '--cpu-prof-dir', profDir, '--import', './notes/perf-probe/exit-after.mjs', path.join(repo, 'node_modules', '@deepseek-ai', 'dsh', 'lib', 'bin.js'), 'web', '--no-open', '--port', '3099'], {
  cwd: repo, encoding: 'utf8', timeout: 60000,
  env: { ...process.env, PROBE_EXIT_MS: '22000', DEEPSEEK_API_KEY: 'dsh-local-gateway-key', DSH_HOME: home, DSH_PROFILE: 'web', PURGE_PROFILE_DIR: path.join(home, 'profiles', 'web'), DSH_BASE: path.join(repo, 'node_modules', '@deepseek-ai'), DSH_CONTAINER_MANAGED: '1' },
});
console.log(`dsh profiled run: exit=${r.status} wall=${Math.round(performance.now() - t0)} ms`);
const files = fs.readdirSync(profDir).filter((f) => f.endsWith('.cpuprofile'));
for (const f of files) {
  const prof = JSON.parse(fs.readFileSync(path.join(profDir, f), 'utf8'));
  const byId = new Map(prof.nodes.map((n) => [n.id, n]));
  const self = new Map(); // key → µs
  const total = prof.timeDeltas.reduce((a, b) => a + b, 0);
  for (let i = 0; i < prof.samples.length; i++) {
    const n = byId.get(prof.samples[i]); if (!n) continue;
    const cf = n.callFrame; const url = (cf.url || '').replace(/^file:\/\/\/?/, '').replace(/.*\/node_modules\//, 'nm:').replace(repo.replace(/\\/g, '/') + '/', '').replace(/^.*\/@deepseek-ai\//, '@deepseek-ai/');
    const key = `${cf.functionName || '(anonymous)'}  ${url.slice(-70)}:${cf.lineNumber + 1}`;
    self.set(key, (self.get(key) || 0) + prof.timeDeltas[i]);
  }
  const sorted = [...self.entries()].sort((a, b) => b[1] - a[1]);
  console.log(`\n== ${f}: total sampled ${(total / 1000).toFixed(0)} ms, top self-time ==`);
  for (const [k, v] of sorted.slice(0, 45)) console.log(`${(v / 1000).toFixed(0).padStart(7)} ms  ${(100 * v / total).toFixed(1).padStart(5)}%  ${k}`);
  // Category rollup by URL/package
  const cat = new Map();
  const catOf = (k) => { const u = k.slice(k.lastIndexOf('  ') + 2); if (/node:internal|^\(garbage|^\(program|^\(idle/.test(u)) return 'node internals (' + (k.split('  ')[0].slice(0, 18)) + ')'; const m = /(@deepseek-ai\/[^/]+|nm:[^/]+(?:\/[^/]+)?|dsh-purge-community|tsx|src\/|ssh\/|vendor\/)/.exec(u); return m ? m[1] : 'other: ' + u.slice(0, 40); };
  for (const [k, v] of self) { const c = catOf(k); cat.set(c, (cat.get(c) || 0) + v); }
  console.log('   -- by package/function group --');
  for (const [k, v] of [...cat.entries()].sort((a, b) => b[1] - a[1]).slice(0, 30)) console.log(`${(v / 1000).toFixed(0).padStart(7)} ms  ${(100 * v / total).toFixed(1).padStart(5)}%  ${k}`);
}
