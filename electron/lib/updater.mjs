// Desktop update carrier — implements the upstream `window.dshDesktop`
// protocol (protocolVersion 1) on top of electron-updater, so the web app's
// built-in update UI (settings → general version row, update indicator,
// update toasts) lights up against THIS fork's own feed.
//
// Protocol surface consumed by dsh-client-ui-settings-general:
//   carrier = globalThis.dshDesktop, used only when carrier.protocolVersion === 1
//   carrier.updates:  subscribe(cb(presentation)) / status():Promise<presentation>
//                     open():Promise<void>   (idle|error → check; available → download; ready → install)
//   carrier.updates.channels: subscribe(cb(state)) / get():Promise<state>
//                     set(channel):Promise<{kind,reason?,state?}>
//                     unlockNightly():Promise<{kind,reason?,state?}>
//   presentation = { phase: 'idle'|'checking'|'available'|'downloading'|'verifying'
//                          |'installing'|'ready'|'error',
//                    version?, percent?, error?, configurationError? }
//   state        = { channel: 'stable'|'develop'|'nightly'|null, unlocked: bool,
//                    changing: bool, error?: string }
//
// Feed layout convention (self-hosted, NOT the official feed — the official
// feed ships the genuine shell and would wipe this fork's patched server tree):
//   DSH_UPDATE_FEED_URL points at the *stable* channel directory, i.e. the
//   directory holding latest.yml + the NSIS installer produced by
//   `npm run desktop:build` (dist-desktop-YXX/). develop/nightly are expected
//   as sibling directories: <stable-dir>/../develop/latest.yml etc.
// When no feed URL is configured the bridge is NOT exposed at all — the web
// app silently hides the update UI, same as running under a host without it.
//
// electron-updater is imported dynamically at module load: without the
// dependency the shell still boots and simply reports no update capability.

import fs from 'node:fs';
import path from 'node:path';
import { app, ipcMain } from 'electron';

const CHANNELS = ['stable', 'develop', 'nightly'];
const PERSIST_FILE = 'dsh-updater.json';

// Lazy electron-updater resolution (CJS interop). Top-level await is fine in
// the ESM main process; a missing dependency resolves to null instead of
// crashing the shell.
let updaterModule = null;
try {
  updaterModule = await import('electron-updater');
} catch {
  updaterModule = null;
}
const autoUpdater = updaterModule?.autoUpdater ?? null;

// UI copy keys consumed by updateCopy() on the page side (desktop.update.*).
function mapErrorReason(stage, err) {
  const code = String(err?.code || err?.message || '').toUpperCase();
  if (code.includes('ENOSPC')) return 'download-space';
  if (code.includes('EPERM') || code.includes('EACCES')) return 'download-permission';
  const networkish =
    code.includes('ENOTFOUND') ||
    code.includes('ECONNREFUSED') ||
    code.includes('ECONNRESET') ||
    code.includes('ETIMEDOUT') ||
    code.includes('EPROTO') ||
    code.includes('CERT') ||
    /timeout|network|socket|fetch/i.test(String(err?.message || ''));
  if (stage === 'download') return networkish ? 'download-network' : 'download';
  if (stage === 'install') return networkish ? 'install-network' : 'install';
  return networkish ? 'check-network' : 'check';
}

export function registerDesktopUpdateIpc({ getWindow }) {
  // The capability probe runs synchronously from the sandboxed preload via
  // sendSync, so this handle must exist before any window is created.
  ipcMain.handle('dsh-desktop:update-capability', () => ({
    updates: Boolean(autoUpdater),
    channels: Boolean(autoUpdater),
  }));

  if (!autoUpdater) {
    console.warn('[updater] electron-updater not installed — update bridge disabled');
    return { updatesEnabled: false };
  }

  // Persistence + env: env wins over the persisted baseUrl so a shell can be
  // repointed without touching app data.
  const persistFile = path.join(app.getPath('userData'), PERSIST_FILE);
  function loadPersisted() {
    try {
      return JSON.parse(fs.readFileSync(persistFile, 'utf8'));
    } catch {
      return {};
    }
  }
  function persist(patch) {
    try {
      const next = { ...loadPersisted(), ...patch };
      fs.writeFileSync(persistFile, JSON.stringify(next, null, 2) + '\n', 'utf8');
      return next;
    } catch {
      return loadPersisted();
    }
  }

  const persisted = loadPersisted();
  const baseUrl = (process.env.DSH_UPDATE_FEED_URL || persisted.baseUrl || '').replace(/\/+$/, '');

  // No feed configured → degrade to capability:false even with the package
  // present; the page keeps its update UI hidden.
  if (!baseUrl) {
    ipcMain.removeHandler('dsh-desktop:update-capability');
    ipcMain.handle('dsh-desktop:update-capability', () => ({ updates: false, channels: false }));
    console.warn('[updater] no update feed configured (DSH_UPDATE_FEED_URL / dsh-updater.json) — bridge disabled');
    return { updatesEnabled: false };
  }

  let channel = CHANNELS.includes(persisted.channel) ? persisted.channel : 'stable';
  let unlocked = persisted.unlocked === true;
  let stage = 'check'; // check | download | install — for error-reason mapping
  let presentation = { phase: 'idle' };
  let autoChecking = false; // silent boot check: failures must not raise the error banner

  function channelUrl(name) {
    // stable sits directly at the configured URL (latest.yml right there);
    // develop/nightly are sibling directories of the stable one.
    return name === 'stable' ? baseUrl : `${baseUrl}/${name}`;
  }

  function applyFeed() {
    try {
      autoUpdater.setFeedURL({ provider: 'generic', url: channelUrl(channel) });
      return true;
    } catch (err) {
      console.warn('[updater] setFeedURL failed:', err?.message);
      return false;
    }
  }

  function sendPresentation(next) {
    presentation = next;
    const win = getWindow?.();
    if (win && !win.isDestroyed()) {
      win.webContents.send('dsh-desktop:update-presentation', presentation);
    }
  }

  function channelState() {
    return { channel, unlocked, changing: false, error: undefined };
  }

  function sendChannelState() {
    const win = getWindow?.();
    if (win && !win.isDestroyed()) {
      win.webContents.send('dsh-desktop:channel-state', channelState());
    }
  }

  function describe(info) {
    return info?.version ? { version: info.version } : {};
  }

  // Wire electron-updater events → presentation state machine.
  autoUpdater.autoDownload = false; // open() drives each step explicitly
  autoUpdater.autoInstallOnAppQuit = true; // downloaded but not installed → install on quit
  autoUpdater.allowDowngrade = false;
  autoUpdater.logger = {
    info: (...args) => console.log('[updater]', ...args),
    warn: (...args) => console.warn('[updater]', ...args),
    error: (...args) => console.error('[updater]', ...args),
    debug: () => {},
  };

  autoUpdater.on('checking-for-update', () => {
    sendPresentation({ phase: 'checking' });
  });
  autoUpdater.on('update-available', (info) => {
    sendPresentation({ phase: 'available', ...describe(info) });
    // Available → proceed to download automatically, matching the official
    // host flow where available is a brief transitional phase.
    stage = 'download';
    autoUpdater.downloadUpdate().catch(() => {});
  });
  autoUpdater.on('update-not-available', () => {
    sendPresentation({ phase: 'idle' });
  });
  autoUpdater.on('download-progress', (progress) => {
    sendPresentation({
      phase: 'downloading',
      percent: Math.round(progress?.percent ?? 0),
      version: presentation?.version,
    });
  });
  autoUpdater.on('update-downloaded', (info) => {
    stage = 'install';
    sendPresentation({ phase: 'ready', ...describe(info) });
  });
  autoUpdater.on('error', (err) => {
    if (autoChecking) {
      // Silent boot check: stay idle instead of pinning an error banner.
      autoChecking = false;
      sendPresentation({ phase: 'idle' });
      return;
    }
    sendPresentation({ phase: 'error', error: mapErrorReason(stage, err) });
  });

  if (applyFeed()) {
    console.log(`[updater] feed ready (channel=${channel}): ${channelUrl(channel)}`);
  }

  async function runCheck({ silent = false } = {}) {
    stage = 'check';
    autoChecking = silent;
    try {
      await autoUpdater.checkForUpdates();
    } catch (err) {
      if (!silent) throw err;
      autoChecking = false;
      sendPresentation({ phase: 'idle' });
    }
  }

  ipcMain.handle('dsh-desktop:update-status', () => presentation);

  ipcMain.handle('dsh-desktop:update-open', async () => {
    // Step semantics (mirrors the official host): idle/error → check,
    // available → download, ready → quit-and-install. Busy phases are guarded
    // on the page side; double-guard here anyway.
    const phase = presentation.phase;
    if (phase === 'ready') {
      stage = 'install';
      autoUpdater.quitAndInstall(false, true);
      return { ok: true, action: 'install' };
    }
    if (phase === 'available' || phase === 'downloading') {
      if (phase === 'available') {
        stage = 'download';
        try {
          await autoUpdater.downloadUpdate();
        } catch (err) {
          sendPresentation({ phase: 'error', error: mapErrorReason('download', err) });
          throw err;
        }
      }
      return { ok: true, action: 'download' };
    }
    if (phase === 'checking' || phase === 'verifying' || phase === 'installing') {
      return { ok: true, action: 'noop' };
    }
    await runCheck();
    return { ok: true, action: 'check' };
  });

  ipcMain.handle('dsh-desktop:channel-get', () => channelState());

  ipcMain.handle('dsh-desktop:channel-set', async (_event, requested) => {
    const next = String(requested || '');
    if (!CHANNELS.includes(next) || (next === 'nightly' && !unlocked)) {
      return { kind: 'failed', reason: 'unknown-channel', state: channelState() };
    }
    if (next === channel) {
      return { kind: 'unchanged', state: channelState() };
    }
    channel = next;
    persist({ channel });
    applyFeed();
    sendChannelState();
    // Re-check immediately against the newly selected channel feed.
    await runCheck().catch(() => {});
    return { kind: 'applied', state: channelState() };
  });

  ipcMain.handle('dsh-desktop:channel-unlock-nightly', async () => {
    if (!unlocked) {
      unlocked = true;
      persist({ unlocked: true });
      sendChannelState();
    }
    return { kind: 'applied', state: channelState() };
  });

  // Silent boot check ~15s after boot, like the official host.
  const timer = setTimeout(() => {
    if (!app.isDestroyed()) void runCheck({ silent: true });
  }, 15_000);
  timer.unref?.();

  return { updatesEnabled: true };
}
