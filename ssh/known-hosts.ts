/**
 * KnownHostsStore — SSH 服务器主机指纹 TOFU 存储。
 *
 * TOFU（Trust On First Use）：首次连接记录服务器指纹；后续连接指纹一致则放行，
 * 不一致视为服务器重装或中间人攻击而拒绝（由连接层拒绝）。重新信任需显式调用
 * trust()（UI 的「信任新指纹并重连」或 /api/ssh/trust-host）。
 *
 * 存储为 JSON 文件（known_hosts.json，POSIX 0600），与凭据金库同一目录：
 * DSH_SSH_VAULT_DIR 或 ~/.dsh/ssh。键为 "host:port"，指纹格式
 * "sha256:<43 位无填充 base64>"（与 OpenSSH SHA256 指纹同构，小写前缀）。
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export const FINGERPRINT_PATTERN = /^sha256:[A-Za-z0-9+/]{43}$/;

/** 计算服务器 host key（DER Blob）的 OpenSSH 风格指纹：sha256:<base64 无填充> */
export function fingerprintFromHostKey(hostKey: Buffer): string {
  return 'sha256:' + crypto.createHash('sha256').update(hostKey).digest('base64').replace(/=+$/, '');
}

export type KnownHostCheck =
  | { status: 'new' }
  | { status: 'ok' }
  | { status: 'mismatch'; stored: string; received: string };

interface KnownHostEntry {
  fingerprint: string;
  firstSeenAt: number;
  updatedAt: number;
}

interface KnownHostFile {
  version: 1;
  entries: Record<string, KnownHostEntry>;
}

export function knownHostKey(host: string, port?: number): string {
  return `${host.trim().toLowerCase()}:${port ?? 22}`;
}

export class KnownHostsStore {
  private readonly filePath: string;

  constructor(dir = process.env.DSH_SSH_VAULT_DIR
    ? path.resolve(process.env.DSH_SSH_VAULT_DIR)
    : path.join(os.homedir(), '.dsh', 'ssh')) {
    fs.mkdirSync(dir, { recursive: true });
    this.filePath = path.join(dir, 'known_hosts.json');
  }

  public getStorePath(): string {
    return this.filePath;
  }

  private read(): KnownHostFile {
    try {
      const raw = fs.readFileSync(this.filePath, 'utf8');
      const parsed = JSON.parse(raw) as KnownHostFile;
      if (parsed && parsed.version === 1 && parsed.entries && typeof parsed.entries === 'object') {
        return parsed;
      }
    } catch {
      // 缺失或损坏 → 重置（指纹存储不含敏感信息，重建无损失）
    }
    return { version: 1, entries: {} };
  }

  private write(file: KnownHostFile): void {
    fs.writeFileSync(this.filePath, JSON.stringify(file, null, 2), { encoding: 'utf8', mode: 0o600 });
  }

  /** TOFU 校验：首次记录并放行；一致放行；不一致拒绝并携带双方指纹 */
  public check(key: string, fingerprint: string): KnownHostCheck {
    const file = this.read();
    const entry = file.entries[key];
    if (!entry) {
      file.entries[key] = { fingerprint, firstSeenAt: Date.now(), updatedAt: Date.now() };
      this.write(file);
      return { status: 'new' };
    }
    if (entry.fingerprint === fingerprint) return { status: 'ok' };
    return { status: 'mismatch', stored: entry.fingerprint, received: fingerprint };
  }

  /** 显式重新信任（覆盖旧指纹） */
  public trust(key: string, fingerprint: string): void {
    const file = this.read();
    const prev = file.entries[key];
    file.entries[key] = {
      fingerprint,
      firstSeenAt: prev?.firstSeenAt ?? Date.now(),
      updatedAt: Date.now(),
    };
    this.write(file);
  }

  public getFingerprint(key: string): string | null {
    return this.read().entries[key]?.fingerprint ?? null;
  }
}
