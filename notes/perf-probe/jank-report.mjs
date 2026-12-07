// Prints the detailed attribution sections of jank-result.json (who blocked the frame).
import fs from 'node:fs';
const file = process.argv[2] || 'notes/perf-probe/jank-result.json';
const r = JSON.parse(fs.readFileSync(file, 'utf8'));
const only = process.argv[3] ? process.argv[3].split(',') : null;
for (const [name, s] of Object.entries(r.scenarios)) {
  if (only && !only.includes(name)) continue;
  console.log(`\n==================== ${name} (${s.wallMs}ms) ${s.skipped ? 'SKIPPED ' + s.skipped : ''}`);
  if (s.skipped) continue;
  console.log('metrics ' + JSON.stringify(s.metrics));
  console.log('procs   ' + JSON.stringify(s.procs));
  console.log('events(input) ' + JSON.stringify(s.events?.slice(0, 12)));
  console.log('LoAF count=' + s.loafs.count + ' total=' + s.loafs.totalMs + 'ms blocking=' + s.loafs.blockingMs + 'ms forcedLayout=' + s.loafs.forcedLayoutMs + 'ms');
  for (const w of s.loafs.worst) console.log('  LoAF@' + w.at + ' ' + w.ms + 'ms  ' + w.scripts.join(' | '));
  console.log('LoAF scripts by ms:');
  for (const [k, v] of s.loafs.byScriptMs) console.log('  ' + String(v).padStart(8) + '  ' + k);
  if (s.profile) {
    console.log('CPU self by bucket:');
    for (const [k, v] of s.profile.selfByBucketMs.slice(0, 25)) console.log('  ' + String(v).padStart(8) + '  ' + k);
    console.log('top self functions:');
    for (const [k, v] of s.profile.topSelfFunctionsMs.slice(0, 30)) console.log('  ' + String(v).padStart(8) + '  ' + k);
    console.log('plugin inclusive functions:');
    for (const [k, v] of s.profile.pluginInclusiveFunctionsMs.slice(0, 25)) console.log('  ' + String(v).padStart(8) + '  ' + k);
  }
  if (s.ack) console.log('switch ack/paint ' + JSON.stringify(s.ack));
}
