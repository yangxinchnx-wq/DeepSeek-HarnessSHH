import http from 'node:http';
import { SshCredentialVault, encryptCredentialPayload, decryptCredentialPayload } from './crypto-vault.ts';
import { SshSessionManager, computeTabBadgeState, formatHeroConnectedText } from './ssh-manager.ts';
import { FINGERPRINT_PATTERN, knownHostKey } from './known-hosts.ts';
import { SSH_CLIENT_CSS_APPEND, SSH_CLIENT_RUNTIME_COMPONENTS } from './client-ui.ts';

export {
  SshCredentialVault,
  encryptCredentialPayload,
  decryptCredentialPayload,
  SshSessionManager,
  computeTabBadgeState,
  formatHeroConnectedText,
  SSH_CLIENT_CSS_APPEND,
  SSH_CLIENT_RUNTIME_COMPONENTS,
};

const defaultSshManager = new SshSessionManager();

export function getGlobalSshManager(): SshSessionManager {
  return defaultSshManager;
}

function readJsonBody(req: http.IncomingMessage): Promise<Record<string, unknown>> {
  return new Promise((resolve) => {
    const chunks: Buffer[] = [];
    req.on('data', (chunk: Buffer) => chunks.push(chunk));
    req.on('end', () => {
      try {
        const raw = Buffer.concat(chunks).toString('utf8');
        resolve(raw ? (JSON.parse(raw) as Record<string, unknown>) : {});
      } catch {
        resolve({});
      }
    });
    req.on('error', () => resolve({}));
  });
}

function sendJson(res: http.ServerResponse, statusCode: number, payload: unknown): void {
  res.writeHead(statusCode, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
  });
  res.end(JSON.stringify(payload));
}

export async function handleSshApiRequest(
  req: http.IncomingMessage,
  res: http.ServerResponse,
  manager: SshSessionManager = defaultSshManager,
): Promise<boolean> {
  const rawUrl = req.url || '/';
  if (!rawUrl.startsWith('/api/ssh')) {
    return false;
  }

  const parsedUrl = new URL(rawUrl, 'http://127.0.0.1');

  if (req.method === 'POST' && parsedUrl.pathname === '/api/ssh/connect') {
    const body = await readJsonBody(req);
    const sessionId = String(body.sessionId || '').trim();
    const host = String(body.host || '').trim();
    const username = String(body.username || '').trim();
    const password = String(body.password || '');
    const authMode = body.authMode === 'key' ? 'key' : 'password';
    const privateKey = String(body.privateKey ?? '').trim();
    const passphrase = String(body.passphrase ?? '');
    const portNum = Number(body.port ?? 22);
    const port = Number.isInteger(portNum) && portNum >= 1 && portNum <= 65535 ? portNum : 22;

    if (!sessionId) {
      sendJson(res, 400, { ok: false, error: 'Missing sessionId' });
      return true;
    }
    // 防滥用上限：私钥文本最大 64KB（OpenSSH ed25519/RSA 私钥通常 <10KB）
    if (privateKey.length > 64 * 1024) {
      sendJson(res, 400, { ok: false, error: '私钥内容过大，请检查是否误粘贴了非私钥文本' });
      return true;
    }

    const result = await manager.connectSession({
      sessionId,
      host,
      username,
      password,
      authMode,
      privateKey,
      passphrase,
      port,
    });
    sendJson(res, 200, result);
    return true;
  }

  if (req.method === 'POST' && parsedUrl.pathname === '/api/ssh/disconnect') {
    const body = await readJsonBody(req);
    const sessionId = String(body.sessionId || '').trim();
    if (sessionId) {
      manager.disconnectSession(sessionId);
    }
    sendJson(res, 200, { ok: true });
    return true;
  }

  if (req.method === 'POST' && parsedUrl.pathname === '/api/ssh/trust-host') {
    // 显式重新信任服务器指纹（TOFU mismatch 后由 UI「信任新指纹并重连」调用）
    const body = await readJsonBody(req);
    const host = String(body.host || '').trim();
    const portNum = Number(body.port ?? 22);
    const fingerprint = String(body.fingerprint || '').trim();
    if (!host) {
      sendJson(res, 400, { ok: false, error: 'Missing host' });
      return true;
    }
    if (!Number.isFinite(portNum) || portNum < 1 || portNum > 65535) {
      sendJson(res, 400, { ok: false, error: 'Invalid port' });
      return true;
    }
    if (!FINGERPRINT_PATTERN.test(fingerprint)) {
      sendJson(res, 400, { ok: false, error: '指纹格式无效（应为 sha256:<43 位 base64>）' });
      return true;
    }
    manager.getKnownHosts().trust(knownHostKey(host, portNum), fingerprint);
    sendJson(res, 200, { ok: true });
    return true;
  }

  if (req.method === 'GET' && parsedUrl.pathname === '/api/ssh/status') {
    const sessionId = parsedUrl.searchParams.get('sessionId') || '';
    if (sessionId) {
      const state = manager.getSessionState(sessionId);
      sendJson(res, 200, { ok: true, state });
      return true;
    }
    const sessions = manager.getAllSessionsState();
    sendJson(res, 200, { ok: true, sessions });
    return true;
  }

  sendJson(res, 404, { ok: false, error: 'Not found' });
  return true;
}
