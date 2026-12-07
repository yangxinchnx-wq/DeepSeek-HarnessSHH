// Phase 1: revert the bad "npm view latest" bump (stable-line versions back to
// the user's original pins). Phase 2: bump every @deepseek-ai/* dep to
// 0.2.3-alpha.4 when that exact version exists on the registry; keep the pin
// otherwise. Text-level edits to preserve the file's formatting.
const { execSync } = require('node:child_process');
const fs = require('node:fs');
const REG = 'https://registry.npmmirror.com';

const REVERT = {
  '@deepseek-ai/cordis-plugin-group': '~1.2.0-alpha.2',
  '@deepseek-ai/dsh': '0.2.3-alpha.4',
  '@deepseek-ai/dsh-anonymous-user-id': '0.2.3-alpha.3',
  '@deepseek-ai/dsh-attachment': '0.2.3-alpha.3',
  '@deepseek-ai/dsh-bash-local': '0.2.3-alpha.3',
  '@deepseek-ai/dsh-brand': '0.2.3-alpha.3',
  '@deepseek-ai/dsh-client-ui-slots': '0.2.3-alpha.3',
  '@deepseek-ai/dsh-compaction': '0.2.3-alpha.3',
  '@deepseek-ai/dsh-compaction-image-offload': '0.2.3-alpha.3',
  '@deepseek-ai/dsh-deepseek-account': '0.2.3-alpha.3',
  '@deepseek-ai/dsh-error': '0.2.3-alpha.3',
  '@deepseek-ai/dsh-fs': '0.2.3-alpha.3',
  '@deepseek-ai/dsh-jobs': '0.2.3-alpha.3',
  '@deepseek-ai/dsh-llm': '0.2.3-alpha.3',
  '@deepseek-ai/dsh-llm-deepseek': '0.2.3-alpha.3',
  '@deepseek-ai/dsh-ptc-runtime': '0.2.3-alpha.3',
  '@deepseek-ai/dsh-sandbox': '0.2.3-alpha.3',
  '@deepseek-ai/dsh-scope': '0.2.3-alpha.3',
  '@deepseek-ai/dsh-sdk-protocol': '0.2.3-alpha.3',
  '@deepseek-ai/dsh-session': '0.2.3-alpha.3',
  '@deepseek-ai/dsh-session-persistence': '0.2.3-alpha.3',
  '@deepseek-ai/dsh-session-projection': '0.2.3-alpha.3',
  '@deepseek-ai/dsh-session-query': '0.2.3-alpha.3',
  '@deepseek-ai/dsh-session-telemetry': '0.2.3-alpha.3',
  '@deepseek-ai/dsh-session-title-llm': '0.2.3-alpha.3',
  '@deepseek-ai/dsh-shell': '0.2.3-alpha.3',
  '@deepseek-ai/dsh-spill': '0.2.3-alpha.3',
  '@deepseek-ai/dsh-timeout': '0.2.3-alpha.3',
  '@deepseek-ai/dsh-typert-protocol': '0.2.3-alpha.3',
  '@deepseek-ai/dsh-util-time': '0.2.3-alpha.3',
  '@deepseek-ai/dsh-util-values': '0.2.3-alpha.3',
  '@deepseek-ai/dsh-util-workspace-path': '0.2.3-alpha.3',
  '@deepseek-ai/dsh-workflow': '0.2.3-alpha.3',
  '@deepseek-ai/schemastery': '3.20.0-alpha.2',
};

let raw = fs.readFileSync('package.json', 'utf8');
for (const [name, orig] of Object.entries(REVERT)) {
  const re = new RegExp(`"${name}": "[^"]*"`);
  if (!re.test(raw)) { console.log(`REVERT MISS ${name}`); continue; }
  raw = raw.replace(re, `"${name}": "${orig}"`);
}
fs.writeFileSync('package.json', raw);
console.log('phase 1 (revert) done');

// Phase 2: bump to alpha.4 where the registry has it.
const pkg = JSON.parse(raw);
for (const name of Object.keys(pkg.dependencies)) {
  if (!name.startsWith('@deepseek-ai/')) continue;
  let hasAlpha4 = false;
  try {
    execSync(`npm view "${name}@0.2.3-alpha.4" version --registry=${REG}`, { stdio: 'pipe' });
    hasAlpha4 = true;
  } catch { /* not published */ }
  if (!hasAlpha4) { console.log(`keep    ${name} (no 0.2.3-alpha.4)`); continue; }
  const re = new RegExp(`"${name}": "([^"]*)"`);
  const m = raw.match(re);
  if (!m) { console.log(`MISS    ${name}`); continue; }
  const prefix = m[1].startsWith('~') ? '~' : '';
  raw = raw.replace(re, `"${name}": "${prefix}0.2.3-alpha.4"`);
  console.log(`bump    ${name}: ${m[1]} -> ${prefix}0.2.3-alpha.4`);
}
fs.writeFileSync('package.json', raw);
console.log('phase 2 (bump) done');
