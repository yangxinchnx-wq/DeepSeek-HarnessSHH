import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';

export interface SshHostEntry {
  alias: string;
  hostName: string;
  user: string;
  port: number;
  identityFile: string;
}

function sshConfigPath(): string {
  return path.join(os.homedir(), '.ssh', 'config');
}

/** Parse concrete Host aliases out of an OpenSSH client config file. */
export function parseSshConfigHosts(text: string): SshHostEntry[] {
  const entries: SshHostEntry[] = [];
  let current: SshHostEntry[] = [];
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const match = line.match(/^(\S+)(?:\s+(.*))?$/);
    if (!match) continue;
    const key = match[1].toLowerCase();
    const value = (match[2] || '').trim();
    if (key === 'host') {
      current = [];
      for (const alias of value.split(/\s+/).filter(Boolean)) {
        // Wildcard / negated patterns are not concrete hosts the exec-host
        // discovery can register (it only contributes concrete aliases).
        if (/[*?!]/.test(alias)) continue;
        const entry: SshHostEntry = { alias, hostName: '', user: '', port: 22, identityFile: '' };
        current.push(entry);
        entries.push(entry);
      }
      continue;
    }
    if (key === 'match') {
      current = [];
      continue;
    }
    if (current.length === 0 || !value) continue;
    if (key === 'hostname') {
      for (const e of current) e.hostName = value;
    } else if (key === 'user') {
      for (const e of current) e.user = value;
    } else if (key === 'port') {
      const n = Number(value);
      if (Number.isInteger(n) && n >= 1 && n <= 65535) for (const e of current) e.port = n;
    } else if (key === 'identityfile') {
      const cleaned = value.replace(/^"(.*)"$/, '$1');
      for (const e of current) e.identityFile = cleaned;
    }
  }
  const seen = new Set<string>();
  return entries.filter((e) => {
    if (seen.has(e.alias)) return false;
    seen.add(e.alias);
    return true;
  });
}

function readJsonBody(req: http.IncomingMessage): Promise<Record<string, unknown>> {
  return new Promise((resolve) => {
    const chunks: Buffer[] = [];
    let size = 0;
    req.on('data', (chunk: Buffer) => {
      size += chunk.length;
      if (size <= 64 * 1024) chunks.push(chunk);
    });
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

function hasUnsafeChars(value: string): boolean {
  return /[\r\n\0]/.test(value);
}

const ALIAS_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/;

export async function handleExecHostSshConfigApiRequest(
  req: http.IncomingMessage,
  res: http.ServerResponse,
): Promise<boolean> {
  const rawUrl = req.url || '/';
  if (!rawUrl.startsWith('/api/dsh-exec-host/')) return false;
  const url = new URL(rawUrl, 'http://127.0.0.1');
  if (url.pathname !== '/api/dsh-exec-host/ssh-hosts') {
    sendJson(res, 404, { ok: false, error: 'Not found' });
    return true;
  }

  const configPath = sshConfigPath();

  if (req.method === 'GET') {
    let text = '';
    try {
      text = fs.existsSync(configPath) ? fs.readFileSync(configPath, 'utf8') : '';
    } catch {
      text = '';
    }
    sendJson(res, 200, { ok: true, configPath, hosts: parseSshConfigHosts(text) });
    return true;
  }

  if (req.method !== 'POST') {
    sendJson(res, 405, { ok: false, error: 'Method not allowed' });
    return true;
  }

  const body = await readJsonBody(req);
  const alias = String(body.alias ?? '').trim();
  const hostName = String(body.hostName ?? '').trim();
  const user = String(body.user ?? '').trim();
  const identityFile = String(body.identityFile ?? '').trim();
  const portRaw = body.port;
  const portNum =
    portRaw === undefined || portRaw === null || String(portRaw).trim() === '' ? 22 : Number(portRaw);

  if (!ALIAS_RE.test(alias)) {
    sendJson(res, 400, {
      ok: false,
      error: '别名无效：只能用字母/数字开头，包含字母、数字、点、下划线、连字符（最长 64）',
    });
    return true;
  }
  if (!hostName || hasUnsafeChars(hostName) || /\s/.test(hostName) || hostName.length > 255) {
    sendJson(res, 400, { ok: false, error: '主机地址（HostName）不能为空，且不能包含空白字符' });
    return true;
  }
  if (!user || hasUnsafeChars(user) || /\s/.test(user) || user.length > 64) {
    sendJson(res, 400, { ok: false, error: '用户名不能为空，且不能包含空白字符' });
    return true;
  }
  if (!Number.isInteger(portNum) || portNum < 1 || portNum > 65535) {
    sendJson(res, 400, { ok: false, error: '端口必须是 1-65535 的整数' });
    return true;
  }
  if (identityFile && (hasUnsafeChars(identityFile) || identityFile.length > 512)) {
    sendJson(res, 400, { ok: false, error: '私钥路径无效（不能换行，最长 512）' });
    return true;
  }

  let existing = '';
  try {
    fs.mkdirSync(path.dirname(configPath), { recursive: true });
    if (fs.existsSync(configPath)) existing = fs.readFileSync(configPath, 'utf8');
  } catch (err) {
    sendJson(res, 500, { ok: false, error: `读取 ~/.ssh/config 失败：${(err as Error).message}` });
    return true;
  }

  if (parseSshConfigHosts(existing).some((h) => h.alias === alias)) {
    sendJson(res, 409, { ok: false, error: `Host 别名「${alias}」已存在于 ~/.ssh/config` });
    return true;
  }

  const lines = [`Host ${alias}`, `  HostName ${hostName}`, `  User ${user}`, `  Port ${portNum}`];
  if (identityFile) lines.push(`  IdentityFile ${identityFile}`);
  const block = `${lines.join('\n')}\n`;
  let separator = '';
  if (existing.length > 0) {
    separator = existing.endsWith('\n') ? '\n' : '\n\n';
  }
  const nextText = existing + separator + block;
  try {
    if (existing.length === 0) {
      fs.writeFileSync(configPath, nextText, { encoding: 'utf8', mode: 0o600 });
    } else {
      fs.appendFileSync(configPath, separator + block, 'utf8');
    }
  } catch (err) {
    sendJson(res, 500, { ok: false, error: `写入 ~/.ssh/config 失败：${(err as Error).message}` });
    return true;
  }

  sendJson(res, 200, {
    ok: true,
    configPath,
    hosts: parseSshConfigHosts(nextText),
    added: { alias, hostName, user, port: portNum, identityFile },
  });
  return true;
}
