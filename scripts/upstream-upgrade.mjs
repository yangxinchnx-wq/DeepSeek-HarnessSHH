// Upstream upgrade: move the @deepseek-ai/* dependency stack to the latest
// upstream release, verify the local mods (patches) still apply, then build.
//
// Usage:
//   node scripts/upstream-upgrade.mjs --check       # compare current vs upstream
//   node scripts/upstream-upgrade.mjs --deps-only   # upgrade deps + verify, no build
//   node scripts/upstream-upgrade.mjs               # upgrade + verify + build installer
//
// The mods themselves live in this repo (vendor/dsh-harness-community,
// src/utils/dsh-client-patches.ts); upstream only provides the
// @deepseek-ai/* packages, so an upgrade is a dependency bump plus a patch
// sanity check before the (slow) packaging step.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const REGISTRY = process.env.DSH_NPM_REGISTRY || 'https://registry.npmmirror.com';
const OFFICIAL_FEED = 'https://download.deepseek.com/dsh-desk/feeds/win-x64/stable.yml';
const PKG = path.join(root, 'package.json');
const args = new Set(process.argv.slice(2));
const checkOnly = args.has('--check');
const depsOnly = args.has('--deps-only');

const pkg = JSON.parse(fs.readFileSync(PKG, 'utf8'));
const dependencies = pkg.dependencies || {};

function run(command, commandArgs) {
  return new Promise((resolve) => {
    // Node on Windows refuses to spawn .cmd shims without a shell (EINVAL).
    const useShell = process.platform === 'win32' && /\.cmd$/i.test(command);
    const child = useShell
      ? spawn([command, ...commandArgs].join(' '), { cwd: root, stdio: 'inherit', shell: true })
      : spawn(command, commandArgs, { cwd: root, stdio: 'inherit' });
    child.on('error', () => resolve(1));
    child.on('exit', (code) => resolve(code ?? 1));
  });
}

async function fetchJson(url) {
  const res = await fetch(url, { cache: 'no-store' });
  if (!res.ok) throw new Error(`${url} -> HTTP ${res.status}`);
  return res.json();
}

function compare(a, b) {
  return a.localeCompare(b, undefined, { numeric: true });
}

async function readOfficialVersion() {
  try {
    const res = await fetch(OFFICIAL_FEED, { cache: 'no-store' });
    if (res.ok) {
      const match = (await res.text()).match(/^version:\s*(\S+)/m);
      if (match) return match[1];
    }
  } catch {}
  return null;
}

async function readNpmLatest() {
  const meta = await fetchJson(`${REGISTRY}/@deepseek-ai%2Fdsh`);
  return meta['dist-tags'].latest;
}

const current = Object.entries(dependencies).find(([name]) => name === '@deepseek-ai/dsh')?.[1]?.replace(/^[~^]/, '') || 'unknown';
const npmLatest = await readNpmLatest();
const officialVersion = await readOfficialVersion();
const target = npmLatest;

console.log(`[upgrade] current  @deepseek-ai/*  ${current}`);
console.log(`[upgrade] npm latest             ${npmLatest}`);
console.log(`[upgrade] official desktop feed  ${officialVersion || 'unreachable'}`);

if (target === current) {
  console.log('[upgrade] already on the latest upstream version — nothing to do');
  process.exit(0);
}
if (compare(target, current) < 0) {
  console.log(`[upgrade] upstream latest ${target} is older than the pinned ${current} — refusing to downgrade`);
  process.exit(1);
}
if (checkOnly) {
  console.log('[upgrade] run without --check to upgrade');
  process.exit(0);
}

// Resolve the exact package versions the upstream release itself depends on,
// so the whole @deepseek-ai stack moves together instead of mixing versions.
const meta = await fetchJson(`${REGISTRY}/@deepseek-ai%2Fdsh/${target}`);
const upstreamDeps = { ...(meta.dependencies || {}), ...(meta.peerDependencies || {}), '@deepseek-ai/dsh': target };

async function registryVersionExists(name, version) {
  try {
    const res = await fetch(`${REGISTRY}/${encodeURIComponent(name)}/${version}`, { cache: 'no-store' });
    return res.ok;
  } catch {
    return false;
  }
}

const nextDependencies = { ...dependencies };
const changed = [];
for (const [name, currentPin] of Object.entries(dependencies)) {
  if (!name.startsWith('@deepseek-ai/')) continue;
  let version = null;
  if (upstreamDeps[name]) {
    version = String(upstreamDeps[name]).replace(/^[~^]/, '');
  } else if (name.startsWith('@deepseek-ai/dsh-') && currentPin === current) {
    // Packages pinned to the previous dsh release move in lockstep with it.
    version = target;
    if (!(await registryVersionExists(name, version))) {
      console.warn(`[upgrade] skip ${name}: ${version} is not published on the registry`);
      continue;
    }
  }
  if (!version || version === currentPin) continue;
  nextDependencies[name] = version;
  changed.push(`${name}  ${currentPin} -> ${version}`);
}
if (changed.length === 0) {
  console.log('[upgrade] upstream release pins the same versions — nothing to install');
  process.exit(0);
}
console.log('[upgrade] dependency changes:');
for (const line of changed) console.log(`  ${line}`);

pkg.dependencies = nextDependencies;
fs.writeFileSync(PKG, `${JSON.stringify(pkg, null, 2)}\n`);

console.log('[upgrade] installing …');
const installCode = await run(process.platform === 'win32' ? 'npm.cmd' : 'npm', ['install', '--no-audit', '--no-fund']);
if (installCode !== 0) {
  console.error('[upgrade] npm install failed — roll back with: git checkout package.json package-lock.json && npm install');
  process.exit(installCode);
}

console.log('[upgrade] running the patch tests …');
const testCode = await run(process.platform === 'win32' ? 'npm.cmd' : 'npm', ['test']);
if (testCode !== 0) {
  console.error('[upgrade] patch tests failed — the mods need fixing before this upstream version can ship.');
  console.error('[upgrade] inspect the failures above, or roll back with: git checkout package.json package-lock.json && npm install');
  process.exit(testCode);
}

console.log('[upgrade] applying the boot sync against the new bundles …');
const syncCode = await run(process.execPath, ['node_modules/tsx/dist/cli.mjs', 'scripts/dev-sync.ts']);
if (syncCode !== 0) {
  console.error('[upgrade] boot sync failed — the string anchors in src/utils/dsh-client-patches.ts need updating.');
  process.exit(syncCode);
}

if (depsOnly) {
  console.log('[upgrade] dependencies upgraded and verified; skipping the installer build');
  process.exit(0);
}

console.log('[upgrade] building the installer …');
const buildCode = await run(process.platform === 'win32' ? 'npm.cmd' : 'npm', ['run', 'desktop:build']);
process.exit(buildCode);
