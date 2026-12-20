// Dev auto-reload watcher.
//
// This project has no HMR: the client UI is produced by a boot sync that
// compiles vendor/dsh-harness-community into node_modules and patches the
// upstream @deepseek-ai bundles (see src/utils/dsh-upstream-sync.ts). Running
// `npm run dev:watch` keeps that sync in step with the sources: on every save
// it re-runs the sync and then POSTs to the Electron shell's loopback reload
// endpoint (electron/lib/dev-reload.mjs) to reload the window — no server
// restart, no manual refresh.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
// Loopback endpoint served by the Electron shell in dev (see electron/lib/dev-reload.mjs).
const RELOAD_URL = 'http://127.0.0.1:47821/reload';
// The shell proxies the web app on this port (electron/lib/config.mjs honours PORT too).
const APP_URL = `http://127.0.0.1:${process.env.PORT || 3000}/`;
const WATCH_DIRS = ['plugins', 'vendor/dsh-harness-community', 'vendor/dsh-superagent', 'src/utils'];
const SOURCE_FILE = /\.(ts|js|mjs|cjs|json|css|ya?ml|html)$/i;
const DEBOUNCE_MS = 350;
// dsh-client-modules re-stats the served artifacts on its own watch cycle, so
// the revisioned ?rev= URLs in the HTML lag the bundle write by a few hundred ms.
// Reloading before the new revision is advertised makes the browser reuse its
// immutable cache entry for the old URL — the window would then repaint the
// previous UI. Wait for the advertised revisions to move first.
const REVISION_WAIT_MS = 4000;
const REVISION_POLL_MS = 200;

let timer = null;
let running = false;
let queued = false;

function schedule() {
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => {
    timer = null;
    runSync();
  }, DEBOUNCE_MS);
}

async function readRevisions() {
  const res = await fetch(APP_URL, { cache: 'no-store' });
  const html = await res.text();
  return [...html.matchAll(/rev=([0-9a-f]{8,})/g)].map((m) => m[1]).join(',');
}

async function waitForNewRevisions(before, timeoutMs) {
  const startedAt = Date.now();
  while (Date.now() - startedAt < timeoutMs) {
    await new Promise((resolve) => setTimeout(resolve, REVISION_POLL_MS));
    try {
      if ((await readRevisions()) !== before) return true;
    } catch {
      return false;
    }
  }
  return false;
}

async function runSync() {
  if (running) {
    queued = true;
    return;
  }
  running = true;
  const startedAt = Date.now();
  const revisionsBefore = await readRevisions().catch(() => null);
  const child = spawn(
    process.execPath,
    [path.join(root, 'node_modules', 'tsx', 'dist', 'cli.mjs'), path.join(root, 'scripts', 'dev-sync.ts')],
    { cwd: root, stdio: ['ignore', 'pipe', 'pipe'] },
  );
  let output = '';
  child.stdout.on('data', (chunk) => {
    output += chunk.toString();
  });
  child.stderr.on('data', (chunk) => {
    output += chunk.toString();
  });
  child.on('exit', async (code) => {
    if (code === 0) {
      const syncedMs = Date.now() - startedAt;
      const moved = revisionsBefore ? await waitForNewRevisions(revisionsBefore, REVISION_WAIT_MS) : false;
      try {
        const res = await fetch(RELOAD_URL, { method: 'POST' });
        const note = revisionsBefore && !moved ? ' (revisions unchanged)' : '';
        console.log(`[dev-watch] synced in ${syncedMs}ms${note} — window reload requested (${res.status})`);
      } catch {
        console.warn('[dev-watch] synced, but the app reload endpoint is unreachable (is the desktop app running?)');
      }
    } else {
      console.error('[dev-watch] sync failed:');
      console.error(output.trim().split('\n').slice(-25).join('\n'));
    }
    running = false;
    if (queued) {
      queued = false;
      schedule();
    }
  });
}

console.log(`[dev-watch] watching ${WATCH_DIRS.join(', ')} (Ctrl+C to stop)`);
for (const dir of WATCH_DIRS) {
  const abs = path.join(root, dir);
  if (!fs.existsSync(abs)) {
    console.warn(`[dev-watch] skip missing dir: ${dir}`);
    continue;
  }
  fs.watch(abs, { recursive: true }, (_event, file) => {
    if (!file) return;
    const rel = String(file).replace(/\\/g, '/');
    if (!SOURCE_FILE.test(rel)) return;
    console.log(`[dev-watch] changed: ${dir}/${rel}`);
    schedule();
  });
}
