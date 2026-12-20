import { app } from 'electron';
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { ELECTRON_DIR } from './config.mjs';

// 服务端子进程的生命周期（启动 / 系统 Node 缺失回退 / 整棵进程树回收 / 日志尾巴）。
let serverChild = null;
let serverLogTail = '';
let fallbackTried = false;

export function getServerLogTail() {
  return serverLogTail;
}

function resolveServerRoot() {
  // Dev: the shell lives in the project root, so does the server tree.
  // Packaged: electron-builder puts the server tree under resources/server
  // (see electron-builder.yml extraResources), outside the asar.
  // NOTE: app.isPackaged is not always reliable when launched from the dev
  // Electron binary via a wrapper (it can be true even though app.getAppPath()
  // points at the real project dir), which made every launch spawn against a
  // non-existent resources/server path (ENOENT) and pop Electron error dialogs.
  // Pick the first candidate that actually contains the server entrypoints.
  const candidates = [];
  if (!app.isPackaged) candidates.push(app.getAppPath());
  candidates.push(app.getAppPath(), path.resolve(ELECTRON_DIR, '..'), process.cwd());
  if (app.isPackaged) candidates.push(path.join(process.resourcesPath, 'server'));
  for (const root of candidates) {
    try {
      if (
        root &&
        existsSync(path.join(root, 'server.ts')) &&
        existsSync(path.join(root, 'node_modules', 'tsx', 'dist', 'cli.mjs'))
      ) {
        return root;
      }
    } catch {
      // ignore unusable candidate
    }
  }
  if (!app.isPackaged) return app.getAppPath();
  return path.join(process.resourcesPath, 'server');
}

// Server host: prefer the system Node (its ABI matches the natively compiled
// modules in node_modules — node-pty, koffi). Fall back to Electron's built-in
// Node (ELECTRON_RUN_AS_NODE=1) when no system Node is on PATH, e.g. packaged.
function startServerProcess(nodeExe, extraEnv) {
  const root = resolveServerRoot();
  const child = spawn(nodeExe, [path.join(root, 'node_modules', 'tsx', 'dist', 'cli.mjs'), path.join(root, 'server.ts')], {
    cwd: root,
    env: { ...process.env, ...extraEnv },
    stdio: ['ignore', 'pipe', 'pipe'],
    windowsHide: true,
  });

  const tail = [];
  const collect = (chunk) => {
    const text = chunk.toString();
    if (tail.push(text) > 80) tail.shift();
    serverLogTail = tail.join('');
    process.stdout.write(text); // surface server logs in the terminal that launched the shell
  };
  child.stdout.on('data', collect);
  child.stderr.on('data', collect);
  child.on('exit', (code) => {
    if (serverChild === child) serverChild = null;
    if (code !== 0 && code !== null) {
      console.error(`[electron-shell] server exited with code ${code}`);
    }
  });

  return child;
}

export function spawnServer({ onFallbackReady } = {}) {
  const child = startServerProcess(process.platform === 'win32' ? 'node.exe' : 'node', {});
  child.on('error', (err) => {
    if (serverChild === child) serverChild = null;
    if (err?.code === 'ENOENT' && !fallbackTried) {
      // No system Node on PATH — retry with Electron's embedded Node runtime.
      fallbackTried = true;
      console.warn('[electron-shell] system node not found, falling back to Electron runtime');
      const fallback = startServerProcess(process.execPath, { ELECTRON_RUN_AS_NODE: '1' });
      // Without an error listener a failed fallback spawn throws an uncaught
      // exception in the main process and Electron pops an "Error" dialog.
      fallback.on('error', (fallbackErr) => {
        if (serverChild === fallback) serverChild = null;
        console.error('[electron-shell] fallback server spawn failed:', fallbackErr?.message || fallbackErr);
      });
      serverChild = fallback;
      void onFallbackReady?.(); // re-arm readiness for the fallback process
    } else {
      console.error('[electron-shell] failed to spawn server:', err);
    }
  });

  serverChild = child;
  return child;
}

export function killServerTree() {
  const child = serverChild;
  if (!child || child.killed) return;
  serverChild = null;
  if (process.platform === 'win32') {
    // dsh spawns its own children (web UI, sandbox shells) — kill the whole tree
    spawn('taskkill', ['/pid', String(child.pid), '/T', '/F'], { windowsHide: true })
      .on('error', () => child.kill());
  } else {
    try {
      process.kill(-child.pid, 'SIGTERM'); // kill the process group
    } catch {
      child.kill('SIGTERM');
    }
  }
}
