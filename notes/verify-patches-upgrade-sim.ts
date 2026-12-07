// Simulates an upstream upgrade: runs the patch pipeline against a directory
// holding UNPATCHED alpha.4 bundle files. Expect MISMATCH reports, and expect
// the target file to remain byte-identical afterwards (nothing written).
process.env.DSH_PATCH_VERIFY = '1';

import { createHash } from 'node:crypto';
import fs from 'node:fs';

const target = 'D:\\D\\_dsh-patch-test\\node_modules\\@deepseek-ai\\dsh-client-ui-conversation\\lib\\client.js';
const before = createHash('sha256').update(fs.readFileSync(target)).digest('hex');

const { applyDshClientPatches } = await import('../src/utils/dsh-client-patches.ts');
applyDshClientPatches('D:\\D\\_dsh-patch-test');

const after = createHash('sha256').update(fs.readFileSync(target)).digest('hex');
console.log(before === after
  ? 'FILE-UNCHANGED: target file untouched — guard works'
  : 'FILE-MODIFIED: guard FAILED, file was written');
