import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export type SshAuthMode = 'password' | 'key';

export interface SshCredentialInput {
  sessionId: string;
  host: string;
  username: string;
  password: string;
  /** 认证方式：密码（默认，向后兼容旧记录）或私钥 */
  authMode?: SshAuthMode;
  /** 私钥内容（PEM / OpenSSH 格式），仅 authMode='key' 时使用 */
  privateKey?: string;
  /** 私钥口令（可选，加密私钥时使用） */
  passphrase?: string;
  /** SSH 端口（可选，默认 22）。随凭据一起加密存储。 */
  port?: number;
}

export interface EncryptedEnvelope {
  v: 1;
  alg: 'AES-256-GCM';
  kdf: 'scrypt';
  salt: string;
  iv: string;
  tag: string;
  data: string;
  updatedAt: number;
}

interface VaultFileStructure {
  header: 'DSH_SSH_VAULT_V1';
  records: Record<string, EncryptedEnvelope>;
  /** keyHash → sessionId 引用（AES-GCM 密文，AAD=keyHash；解密主记录 AAD 绑定 sessionId，须先查回它） */
  indexes?: Record<string, EncryptedEnvelope>;
}

/**
 * 金库 pepper 持久化：首次运行生成 32 字节随机值写入 vaultDir/.pepper
 * （POSIX 0600；Windows 忽略 mode 位），之后重启复用同一 pepper ——
 * 密钥跨重启稳定，磁盘上仍无明文密码（pepper ≠ 凭据）。
 * 旧版进程内随机 pepper 存的密文在本次改动后仍不可解（loadCredentials 静默丢弃）。
 */
function loadOrCreatePepper(vaultDir: string): Buffer {
  const pepperPath = path.join(vaultDir, '.pepper');
  try {
    fs.mkdirSync(vaultDir, { recursive: true });
    if (fs.existsSync(pepperPath)) {
      const raw = fs.readFileSync(pepperPath, 'utf8').trim();
      if (/^[0-9a-fA-F]{64}$/.test(raw)) return Buffer.from(raw, 'hex');
    }
    const pepper = crypto.randomBytes(32);
    fs.writeFileSync(pepperPath, pepper.toString('hex'), { encoding: 'utf8', mode: 0o600 });
    return pepper;
  } catch {
    // 文件系统不可用：退回进程内随机（行为等同旧版，重启后不可解密）
    return crypto.randomBytes(32);
  }
}

function deriveMasterSecret(pepper: Buffer): Buffer {
  const machineIdParts = [
    os.hostname(),
    os.platform(),
    os.arch(),
    process.cwd(),
    process.env.DSH_SSH_VAULT_SECRET || 'dsh-ssh-zero-plaintext-vault-key-v1',
  ].join('|');
  return crypto.createHmac('sha256', pepper).update(machineIdParts).digest();
}

function getVaultMasterSecret(): Buffer {
  // 模块级默认：主目录金库的 pepper。SshCredentialVault 实例使用其自身 vaultDir。
  const dir = process.env.DSH_SSH_VAULT_DIR
    ? path.resolve(process.env.DSH_SSH_VAULT_DIR)
    : path.join(os.homedir(), '.dsh', 'ssh');
  return deriveMasterSecret(loadOrCreatePepper(dir));
}

export function encryptCredentialPayload(
  payload: SshCredentialInput,
  customSecret?: Buffer,
): EncryptedEnvelope {
  const secret = customSecret ?? getVaultMasterSecret();
  const salt = crypto.randomBytes(16);
  const iv = crypto.randomBytes(12);
  const key = crypto.scryptSync(secret, salt, 32, { N: 16384, r: 8, p: 1 });

  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const aad = Buffer.from(`dsh-ssh-session:${payload.sessionId}`, 'utf8');
  cipher.setAAD(aad);

  const plaintext = Buffer.from(
    JSON.stringify({
      host: payload.host,
      username: payload.username,
      password: payload.password,
      // Key-auth fields ride inside the same encrypted envelope; absent on
      // legacy password-only records, which decrypt with them undefined.
      authMode: payload.authMode,
      privateKey: payload.privateKey,
      passphrase: payload.passphrase,
      port: payload.port,
    }),
    'utf8',
  );

  const encrypted = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const tag = cipher.getAuthTag();

  return {
    v: 1,
    alg: 'AES-256-GCM',
    kdf: 'scrypt',
    salt: salt.toString('base64'),
    iv: iv.toString('base64'),
    tag: tag.toString('base64'),
    data: encrypted.toString('base64'),
    updatedAt: Date.now(),
  };
}

export function decryptCredentialPayload(
  sessionId: string,
  envelope: EncryptedEnvelope,
  customSecret?: Buffer,
): SshCredentialInput {
  const secret = customSecret ?? getVaultMasterSecret();
  const salt = Buffer.from(envelope.salt, 'base64');
  const iv = Buffer.from(envelope.iv, 'base64');
  const tag = Buffer.from(envelope.tag, 'base64');
  const ciphertext = Buffer.from(envelope.data, 'base64');

  const key = crypto.scryptSync(secret, salt, 32, { N: 16384, r: 8, p: 1 });
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
  const aad = Buffer.from(`dsh-ssh-session:${sessionId}`, 'utf8');
  decipher.setAAD(aad);
  decipher.setAuthTag(tag);

  const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
  const parsed = JSON.parse(decrypted.toString('utf8')) as {
    host: string;
    username: string;
    password: string;
    authMode?: SshAuthMode;
    privateKey?: string;
    passphrase?: string;
    port?: number;
  };

  return {
    sessionId,
    host: parsed.host,
    username: parsed.username,
    password: parsed.password,
    authMode: parsed.authMode === 'key' ? 'key' : 'password',
    privateKey: parsed.privateKey,
    passphrase: parsed.passphrase,
    port: typeof parsed.port === 'number' && Number.isFinite(parsed.port) ? parsed.port : undefined,
  };
}

/** sessionId → AES-GCM 引用（AAD=keyHash）：金库索引保持零明文 */
function encryptSessionIdRef(sessionId: string, keyHash: string, secret: Buffer): EncryptedEnvelope {
  const salt = crypto.randomBytes(16);
  const iv = crypto.randomBytes(12);
  const key = crypto.scryptSync(secret, salt, 32, { N: 16384, r: 8, p: 1 });
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  cipher.setAAD(Buffer.from(`dsh-ssh-vault-index:${keyHash}`, 'utf8'));
  const encrypted = Buffer.concat([cipher.update(Buffer.from(sessionId, 'utf8')), cipher.final()]);
  return {
    v: 1,
    alg: 'AES-256-GCM',
    kdf: 'scrypt',
    salt: salt.toString('base64'),
    iv: iv.toString('base64'),
    tag: cipher.getAuthTag().toString('base64'),
    data: encrypted.toString('base64'),
    updatedAt: Date.now(),
  };
}

function decryptSessionIdRef(envelope: EncryptedEnvelope, keyHash: string, secret: Buffer): string {
  const salt = Buffer.from(envelope.salt, 'base64');
  const iv = Buffer.from(envelope.iv, 'base64');
  const tag = Buffer.from(envelope.tag, 'base64');
  const ciphertext = Buffer.from(envelope.data, 'base64');
  const key = crypto.scryptSync(secret, salt, 32, { N: 16384, r: 8, p: 1 });
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAAD(Buffer.from(`dsh-ssh-vault-index:${keyHash}`, 'utf8'));
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString('utf8');
}

export class SshCredentialVault {
  private readonly vaultFilePath: string;
  private readonly secret: Buffer;

  constructor(
    vaultDir = process.env.DSH_SSH_VAULT_DIR
      ? path.resolve(process.env.DSH_SSH_VAULT_DIR)
      : path.join(os.homedir(), '.dsh', 'ssh'),
    customSecret?: Buffer,
  ) {
    fs.mkdirSync(vaultDir, { recursive: true });
    this.vaultFilePath = path.join(vaultDir, '.vault.enc');
    this.secret = customSecret ?? deriveMasterSecret(loadOrCreatePepper(vaultDir));
  }

  public getVaultPath(): string {
    return this.vaultFilePath;
  }

  private readStore(): VaultFileStructure {
    if (!fs.existsSync(this.vaultFilePath)) {
      return { header: 'DSH_SSH_VAULT_V1', records: {} };
    }
    try {
      const raw = fs.readFileSync(this.vaultFilePath, 'utf8');
      const decoded = Buffer.from(raw, 'base64').toString('utf8');
      const parsed = JSON.parse(decoded) as VaultFileStructure;
      if (parsed && parsed.header === 'DSH_SSH_VAULT_V1' && parsed.records) {
        return parsed;
      }
    } catch {
      // Reset corrupted vault
    }
    return { header: 'DSH_SSH_VAULT_V1', records: {} };
  }

  private writeStore(store: VaultFileStructure): void {
    const serialized = Buffer.from(JSON.stringify(store), 'utf8').toString('base64');
    fs.writeFileSync(this.vaultFilePath, serialized, { encoding: 'utf8', mode: 0o600 });
  }

  private hashSessionKey(sessionId: string): string {
    return crypto.createHmac('sha256', this.secret).update(`session:${sessionId}`).digest('hex');
  }

  public saveCredentials(input: SshCredentialInput): void {
    const store = this.readStore();
    const keyHash = this.hashSessionKey(input.sessionId);
    store.records[keyHash] = encryptCredentialPayload(input, this.secret);
    // 索引同样是密文（AES-256-GCM，AAD=keyHash）：枚举时先解出 sessionId
    // 再解主记录（主记录 AAD 绑定 sessionId）。磁盘零明文语义不变。
    store.indexes = { ...(store.indexes ?? {}), [keyHash]: encryptSessionIdRef(input.sessionId, keyHash, this.secret) };
    this.writeStore(store);
  }

  /**
   * 枚举全部可解密记录（服务重启后的自动重连用）。
   * 旧版无 indexes 的记录无法找回 sessionId（AAD 绑定），静默跳过；
   * 解密失败的记录（如 pepper 变更）同样跳过。
   */
  public listSessions(): SshCredentialInput[] {
    const store = this.readStore();
    const out: SshCredentialInput[] = [];
    for (const [keyHash, envelope] of Object.entries(store.records)) {
      try {
        const indexRef = store.indexes?.[keyHash];
        if (!indexRef) continue;
        const sessionId = decryptSessionIdRef(indexRef, keyHash, this.secret);
        out.push(decryptCredentialPayload(sessionId, envelope, this.secret));
      } catch {
        // 跳过不可解密记录（旧版无索引 / pepper 变更）
      }
    }
    return out;
  }

  public loadCredentials(sessionId: string): SshCredentialInput | null {
    const store = this.readStore();
    const keyHash = this.hashSessionKey(sessionId);
    const envelope = store.records[keyHash];
    if (!envelope) return null;
    try {
      return decryptCredentialPayload(sessionId, envelope, this.secret);
    } catch {
      return null;
    }
  }

  public removeCredentials(sessionId: string): void {
    const store = this.readStore();
    const keyHash = this.hashSessionKey(sessionId);
    if (keyHash in store.records) {
      delete store.records[keyHash];
      this.writeStore(store);
    }
  }
}
