/**
 * SshSessionManager — 会话级 SSH 连接状态机 + 凭据金库。
 *
 * 真实连接与遥测由 RemoteHostConnection（ssh2）承担：每会话一条连接，
 * ready/close/error 事件驱动状态迁移，采样循环产出远端真实指标。
 * 凭据（密码或私钥）经 AES-256-GCM 金库加密落盘，状态里不含明文。
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SshCredentialVault, type SshAuthMode } from './crypto-vault.ts';
import { KnownHostsStore } from './known-hosts.ts';
import {
  RemoteHostConnection,
  type SshServerMetrics,
  type RemoteHostAuthInput,
  type RemoteHostEvents,
} from './remote-host.ts';

export type { SshServerMetrics };

export type SshConnectionStatus = 'idle' | 'connecting' | 'connected' | 'error';
export type SshTabBadgeState = 'none' | 'connected' | 'failed_after_success';

export interface SessionSshState {
  sessionId: string;
  host: string;
  username: string;
  status: SshConnectionStatus;
  everConnected: boolean;
  tabBadgeState: SshTabBadgeState;
  heroMessage: string;
  /** 认证方式：密码（默认）或私钥。状态里不含任何明文凭据。 */
  authMode: SshAuthMode;
  /** SSH 端口（缺省 22），查重键 host:port 的一部分 */
  port?: number;
  errorMessage?: string;
  /** 主机指纹变更（TOFU mismatch）时的双方指纹，UI 依此提供「信任新指纹」入口 */
  fingerprintMismatch?: { stored: string; received: string };
  connectedAt?: number;
  metrics: SshServerMetrics | null;
}

export function computeTabBadgeState(
  status: SshConnectionStatus,
  everConnected: boolean,
): SshTabBadgeState {
  if (status === 'connected') {
    return 'connected';
  }
  if (status === 'error' && everConnected) {
    return 'failed_after_success';
  }
  return 'none';
}

export function formatHeroConnectedText(host: string): string {
  const clean = host.trim();
  return clean ? `${clean}已成功连接` : '';
}

/**
 * 校验私钥文本是否为完整的 PEM / OpenSSH 私钥格式。
 * 真实格式级校验：BEGIN/END 标签配对且标签一致，覆盖
 * OPENSSH / RSA / DSA / EC / PKCS#8（ENCRYPTED | PRIVATE）几类常见私钥。
 * 仅验格式，不做密码学解析（真实握手由连接层负责）。
 */
export function isValidPrivateKeyFormat(privateKey: string): boolean {
  const trimmed = String(privateKey ?? '').trim();
  if (!trimmed) return false;
  const lines = trimmed.split(/\r?\n/);
  const first = lines[0]?.trim() ?? '';
  const last = lines[lines.length - 1]?.trim() ?? '';
  // BEGIN 标签必须以 "-----BEGIN " 开头、"PRIVATE KEY-----" 结尾，
  // 中间允许 OPENSSH / RSA / DSA / EC / ENCRYPTED 等类型词（含空格分隔）。
  const beginMatch = /^-----BEGIN ([A-Z0-9]+ )*PRIVATE KEY-----$/.exec(first);
  if (!beginMatch) return false;
  // PKCS#8 的标签为空（BEGIN PRIVATE KEY），捕获组未参与时是 undefined
  const label = beginMatch[1] ?? '';
  return last === `-----END ${label}PRIVATE KEY-----`;
}

/**
 * 配置通道：从环境变量读取默认私钥。
 * - DSH_SSH_KEY_PATH：私钥文件路径（PEM / OpenSSH 格式）
 * - DSH_SSH_KEY_PASSPHRASE：私钥口令（可选）
 * 界面未填写私钥时自动应用；文件不存在或读取失败返回 null。
 */
export function readConfiguredKeyMaterial(): { privateKey: string; passphrase?: string } | null {
  const keyPath = String(process.env.DSH_SSH_KEY_PATH ?? '').trim();
  if (!keyPath) return null;
  try {
    const resolved = path.isAbsolute(keyPath) ? keyPath : path.resolve(process.cwd(), keyPath);
    const privateKey = fs.readFileSync(resolved, 'utf8').trim();
    if (!isValidPrivateKeyFormat(privateKey)) return null;
    const passphrase = String(process.env.DSH_SSH_KEY_PASSPHRASE ?? '');
    return { privateKey, passphrase: passphrase || undefined };
  } catch {
    return null;
  }
}

export interface RemoteConnectionFactoryInput extends RemoteHostAuthInput {}

export type RemoteConnectionFactory = (
  input: RemoteConnectionFactoryInput,
  events: RemoteHostEvents,
  knownHosts?: KnownHostsStore,
) => RemoteHostConnection;

export class SshSessionManager {
  private readonly sessions = new Map<string, SessionSshState>();
  private readonly connections = new Map<string, RemoteHostConnection>();
  private readonly vault: SshCredentialVault;
  private readonly knownHosts: KnownHostsStore;
  private readonly connectionFactory: RemoteConnectionFactory;
  private restorePromise: Promise<string[]> | null = null;

  constructor(
    vault?: SshCredentialVault,
    connectionFactory?: RemoteConnectionFactory,
    knownHosts?: KnownHostsStore,
  ) {
    this.vault = vault ?? new SshCredentialVault();
    this.knownHosts = knownHosts ?? new KnownHostsStore();
    this.connectionFactory =
      connectionFactory ??
      ((input, events) => new RemoteHostConnection(input, events, this.knownHosts));
  }

  public getKnownHosts(): KnownHostsStore {
    return this.knownHosts;
  }

  public getVault(): SshCredentialVault {
    return this.vault;
  }

  /**
   * 主机查重：键为 host:port —— 同 IP 不同端口是两台不同服务器
   * （测试/容器/跳板共存场景），不应互相挤占。
   */
  public isHostnameUsedByAnotherSession(sessionId: string, host: string, port?: number): boolean {
    const normalized = host.trim().toLowerCase();
    if (!normalized) return false;
    const targetPort = port ?? 22;
    for (const [otherSessionId, state] of this.sessions.entries()) {
      if (otherSessionId === sessionId) continue;
      if (state.status !== 'connected') continue;
      const statePort = (state as SessionSshState & { port?: number }).port ?? 22;
      if (state.host.trim().toLowerCase() === normalized && statePort === targetPort) {
        return true;
      }
    }
    return false;
  }

  public async connectSession(input: {
    sessionId: string;
    host: string;
    username: string;
    password: string;
    authMode?: SshAuthMode;
    privateKey?: string;
    passphrase?: string;
    port?: number;
  }): Promise<{ ok: boolean; state: SessionSshState; error?: string }> {
    const sessionId = String(input.sessionId || '').trim();
    const host = String(input.host || '').trim();
    const username = String(input.username || '').trim();
    const password = String(input.password || '');
    const authMode: SshAuthMode = input.authMode === 'key' ? 'key' : 'password';
    // 端口：1-65535 合法，缺省 22
    const port =
      typeof input.port === 'number' && Number.isInteger(input.port) && input.port >= 1 && input.port <= 65535
        ? input.port
        : undefined;

    if (!sessionId) {
      throw new Error('sessionId is required');
    }

    const existing = this.sessions.get(sessionId);
    const priorEverConnected = existing?.everConnected ?? false;

    const fail = (errorMessage: string): { ok: false; state: SessionSshState; error: string } => {
      const failedState: SessionSshState = {
        sessionId,
        host,
        username,
        status: 'error',
        everConnected: priorEverConnected,
        tabBadgeState: computeTabBadgeState('error', priorEverConnected),
        heroMessage: '',
        authMode,
        errorMessage,
        metrics: null,
      };
      this.sessions.set(sessionId, failedState);
      return { ok: false, state: failedState, error: errorMessage };
    };

    // Check duplicate hostname across other connected sessions ("主机名称不能重复")
    if (this.isHostnameUsedByAnotherSession(sessionId, host, port)) {
      return fail('主机名称不能重复，该主机已被其他会话连接');
    }

    // 解析私钥材料：优先用界面粘贴的私钥，其次回退到配置通道（DSH_SSH_KEY_PATH）。
    let privateKey = String(input.privateKey ?? '').trim();
    let passphrase = String(input.passphrase ?? '');
    if (authMode === 'key' && !privateKey) {
      const configured = readConfiguredKeyMaterial();
      if (configured) {
        privateKey = configured.privateKey;
        passphrase = passphrase || configured.passphrase || '';
      }
    }

    // 私钥格式校验（本地可判定的错误在握手前给出精确提示）
    if (authMode === 'key' && privateKey && !isValidPrivateKeyFormat(privateKey)) {
      return fail(
        '私钥格式无效：请粘贴完整的 PEM / OpenSSH 私钥（-----BEGIN … PRIVATE KEY----- 开头并正确闭合）',
      );
    }
    if (authMode === 'key' && !privateKey) {
      return fail('未提供私钥：请在界面粘贴完整私钥，或通过 DSH_SSH_KEY_PATH 配置私钥文件');
    }

    // Save credentials encrypted via AES-256-GCM + scrypt in /ssh/.vault.enc
    // （密钥模式存 privateKey/passphrase 密文，密码模式存 password 密文）
    const hasUsableSecret = authMode === 'key' ? privateKey.length > 0 : password.length > 0;
    if (host && username && hasUsableSecret) {
      this.vault.saveCredentials({
        sessionId,
        host,
        username,
        password,
        authMode,
        privateKey: authMode === 'key' ? privateKey : undefined,
        passphrase: authMode === 'key' && passphrase ? passphrase : undefined,
        port,
      });
    }

    // 真实 SSH 握手（ssh2）：认证失败 / 网络不可达 / 主机不存在都会在超时内失败。
    // 旧的「失败词启发式 + 假成功」演示逻辑已随真实连接移除。
    const connection = this.connectionFactory(
      {
        host,
        port,
        username,
        password,
        privateKey: authMode === 'key' ? privateKey : undefined,
        passphrase: authMode === 'key' && passphrase ? passphrase : undefined,
      },
      {
        onDisconnected: (message) => this.handleRemoteDisconnect(sessionId, message),
        onMetrics: () => {},
      },
      this.knownHosts,
    );
    try {
      await connection.connect(8000);
    } catch (err) {
      connection.destroy();
      // 认证失败是无翻案错误（凭据错误永不可能成功）：清除刚入库的凭据，避免
      // 服务每次重启的自动重连都白白重试。网络类失败保留凭据（临时断网）。
      // ssh2 标记认证失败用 err.level='client-authentication'（消息文本含
      // "All configured authentication methods failed"，勿按旧文本匹配）。
      const authErr = err as Error & { level?: string };
      if (authErr.level === 'client-authentication' || /authentication methods failed/i.test(authErr.message ?? '')) {
        this.vault.removeCredentials(sessionId);
      }
      const mismatch = (err as Error & { fingerprintMismatch?: { stored: string; received: string } })
        .fingerprintMismatch;
      if (mismatch) {
        // 指纹变更：errorMessage 已含双方指纹，失败状态附带结构化字段供 UI 提供重信任入口
        const failedState = fail(err instanceof Error ? err.message : String(err)).state;
        failedState.fingerprintMismatch = mismatch;
        return { ok: false, state: failedState, error: failedState.errorMessage! };
      }
      const failed = fail('云服务器 SSH 连接失败：' + (err instanceof Error ? err.message : String(err)));
      return { ok: false, state: failed.state, error: failed.error };
    }

    // 握手成功：启动远端遥测采样循环。首个周期的 CPU / 磁盘 IO 需要第二个
    // 采样点做差分，稍后自动补齐（UI 显示「—」直到有真实数值）。
    await connection.startSampling(2500).catch(() => {});
    this.connections.set(sessionId, connection);
    const connectedState: SessionSshState = {
      sessionId,
      host,
      username,
      status: 'connected',
      everConnected: true,
      tabBadgeState: computeTabBadgeState('connected', true),
      heroMessage: formatHeroConnectedText(host),
      authMode,
      port,
      connectedAt: Date.now(),
      metrics: connection.latestMetrics,
    };
    this.sessions.set(sessionId, connectedState);

    return {
      ok: true,
      state: connectedState,
    };
  }

  /** 远端连接断开：状态转 error（UI 红点），等待用户重连 */
  private handleRemoteDisconnect(sessionId: string, message: string): void {
    const state = this.sessions.get(sessionId);
    if (!state || state.status !== 'connected') return;
    const failedState: SessionSshState = {
      ...state,
      status: 'error',
      tabBadgeState: computeTabBadgeState('error', state.everConnected),
      heroMessage: '',
      errorMessage: message,
    };
    this.sessions.set(sessionId, failedState);
  }

  /**
   * 服务重启后的自动重连：遍历金库可解密记录逐个真实重连（串行避免风暴）。
   * 恢复失败的记录静默跳过（远端不可达/指纹变更/凭据失效），不阻塞调用方。
   * 单飞：并发调用共享同一次执行。
   */
  public async restoreSessions(): Promise<string[]> {
    if (this.restorePromise) return this.restorePromise;
    this.restorePromise = (async () => {
      const restored: string[] = [];
      for (const cred of this.vault.listSessions()) {
        if (!cred.host || !cred.username) continue;
        const hasSecret = cred.authMode === 'key' ? Boolean(cred.privateKey) : Boolean(cred.password);
        if (!hasSecret) continue;
        try {
          const result = await this.connectSession({
            sessionId: cred.sessionId,
            host: cred.host,
            username: cred.username,
            password: cred.password,
            authMode: cred.authMode,
            privateKey: cred.privateKey,
            passphrase: cred.passphrase,
            port: cred.port,
          });
          if (result.ok) restored.push(cred.sessionId);
        } catch {
          // 单条恢复失败不阻塞其余记录
        }
      }
      return restored;
    })();
    try {
      return await this.restorePromise;
    } finally {
      this.restorePromise = null;
    }
  }

  public getSessionState(sessionId: string): SessionSshState | null {
    const cleanId = String(sessionId || '').trim();
    if (!cleanId) return null;
    const state = this.sessions.get(cleanId);
    if (!state) return null;
    if (state.status === 'connected') {
      state.metrics = this.connections.get(cleanId)?.latestMetrics ?? null;
    }
    return state;
  }

  public getAllSessionsState(): Record<string, SessionSshState> {
    const out: Record<string, SessionSshState> = {};
    for (const [id, state] of this.sessions.entries()) {
      if (state.status === 'connected') {
        state.metrics = this.connections.get(id)?.latestMetrics ?? null;
      }
      out[id] = state;
    }
    return out;
  }

  public disconnectSession(sessionId: string): void {
    const cleanId = String(sessionId || '').trim();
    if (!cleanId) return;
    const connection = this.connections.get(cleanId);
    if (connection) {
      connection.destroy();
      this.connections.delete(cleanId);
    }
    this.sessions.delete(cleanId);
    this.vault.removeCredentials(cleanId);
  }
}
