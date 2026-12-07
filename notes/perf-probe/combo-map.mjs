// Map module boundaries inside the served /plugins/?? combo bundle (line numbers are what V8 reports).
import fs from 'node:fs';
const file = process.argv[2] || 'notes/perf-probe/served-combo.js';
const lines = fs.readFileSync(file, 'utf8').split('\n');
const marks = [];
const pats = [
  /__ModuleLoader__\.load\(\{\s*id\s*:\s*"([^"]+)"/,
  /window\.__ModuleLoader__\.load\(\{\s*id:\s*"([^"]+)"/,
  /\/\*\s*@plugin\s+([\w@/.-]+)/,
  /\/\/\s*=+\s*([\w@/.-]+\/client\.js)\s*=+/,
  /__dsh_module__\("([^"]+)"/,
];
for (let i = 0; i < lines.length; i++) {
  const l = lines[i];
  // only scan the first 400 chars of each line to keep this cheap on minified lines
  const head = l.slice(0, 400);
  for (const p of pats) { const m = p.exec(head); if (m) { marks.push([i + 1, m[1]]); break; } }
  if (/superagent/i.test(head) && /load\(|register|define\(/.test(head) && head.length < 400) marks.push([i + 1, 'superagent? ' + head.slice(0, 80)]);
}
console.log(`lines=${lines.length}; long lines (>50k): ` + lines.map((l, i) => [i + 1, l.length]).filter((x) => x[1] > 50000).map((x) => `L${x[0]}=${x[1]}`).join(', '));
for (const [ln, id] of marks) console.log(`  L${ln}: ${id}`);
if (!marks.length) {
  for (const i of [0, 1, 2, 3, 54, 14971, 14972, 20000, lines.length - 2]) console.log(`L${i + 1}: ${lines[i].slice(0, 160)}`);
}
