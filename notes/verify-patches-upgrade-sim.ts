// Simulates an upstream upgrade: runs the patch pipeline in dry-run mode
// (DSH_PATCH_VERIFY=1) against a directory holding UNPATCHED alpha.4 bundle
// files. Verifies that ALL patch target files remain byte-identical
// afterwards (nothing written), i.e. the guard works for every patch.
process.env.DSH_PATCH_VERIFY = '1';

import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const FIXTURE = 'D:\\D\\_dsh-patch-test';
const targets = [
  ['client-ui-conversation', '@deepseek-ai/dsh-client-ui-conversation/lib/client.js'],
  ['client-ui-workspace', '@deepseek-ai/dsh-client-ui-workspace/lib/client.js'],
  ['client-ui-agent-preset', '@deepseek-ai/dsh-client-ui-agent-preset/lib/client.js'],
  ['client-ui-sidebar', '@deepseek-ai/dsh-client-ui-sidebar/lib/client.js'],
  ['client-ui-theme', '@deepseek-ai/dsh-client-ui-theme/lib/client.js'],
  ['client-ui-schedule', '@deepseek-ai/dsh-client-ui-schedule/lib/client.js'],
];

const sha = (p) => createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const before = new Map();
for (const [name, rel] of targets) {
  const p = path.join(FIXTURE, 'node_modules', rel);
  if (!fs.existsSync(p)) { console.log(`MISSING-FIXTURE: ${name} -> ${rel}`); continue; }
  before.set(name, sha(p));
}

const { applyDshClientPatches } = await import('../src/utils/dsh-client-patches.ts');
applyDshClientPatches(FIXTURE);

let allOk = true;
for (const [name, rel] of targets) {
  const p = path.join(FIXTURE, 'node_modules', rel);
  if (!before.has(name)) { allOk = false; continue; }
  const ok = before.get(name) === sha(p);
  if (!ok) allOk = false;
  console.log(`${ok ? 'FILE-UNCHANGED' : 'FILE-MODIFIED  '}: ${name}`);
}
console.log(allOk
  ? 'GUARD-OK: all patch targets untouched — dry-run guard works'
  : 'GUARD-FAILED: at least one file was written');
process.exitCode = allOk ? 0 : 1;
