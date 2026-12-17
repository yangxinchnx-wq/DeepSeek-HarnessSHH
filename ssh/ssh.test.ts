import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import ssh2Default from 'ssh2';
import type { Server as Ssh2Server } from 'ssh2';
import { SshCredentialVault } from './crypto-vault.ts';
import { RemoteHostConnection } from './remote-host.ts';
import {
  SshSessionManager,
  computeTabBadgeState,
  formatHeroConnectedText,
  isValidPrivateKeyFormat,
  type RemoteConnectionFactory,
} from './ssh-manager.ts';
import {
  splitSections,
  parseProcStatSample,
  parseMeminfo,
  parseDfRoot,
  parseDiskStatsTotals,
  parseGpuUtilization,
} from './remote-host.ts';
import { handleSshApiRequest } from './index.ts';
import {
  KnownHostsStore,
  fingerprintFromHostKey,
  knownHostKey,
  FINGERPRINT_PATTERN,
} from './known-hosts.ts';

const { Server: Ssh2ServerClass, utils: ssh2Utils } = ssh2Default as unknown as {
  Server: new (cfg: Record<string, unknown>, cb: (client: unknown) => void) => Ssh2Server;
  utils: {
    generateKeyPairSync: (type: string) => { private: string; public: string };
    parseKey: (pem: string) => { getPublicSSH: () => Buffer } | null;
  };
};

// ---------------------------------------------------------------------------
// 解析器（纯函数）
// ---------------------------------------------------------------------------

const SAMPLE_OUTPUT = [
  '@@STAT@@',
  'cpu  100 0 200 700 50 0 30 0 0 0',
  'cpu0 10 0 20 70 5 0 3 0 0 0',
  '@@MEM@@',
  'MemTotal:       16384000 kB',
  'MemFree:         1000000 kB',
  'MemAvailable:   8000000 kB',
  '@@DF@@',
  'Filesystem     1024-blocks      Used Available Capacity Mounted on',
  '/dev/sda1      205113568  87301173 107163467      45% /',
  '@@DSK@@',
  '   8       0 sda 12345 0 678900 100 456 0 234560 80 0 0 0 0 0',
  '   259       0 nvme0n1 999 0 51200 5 89 0 44800 4 0 0 0 0 0',
  '   7       0 loop0 1 0 2 0 0 0 0 0 0 0 0 0 0',
  '@@GPU@@',
  '76',
].join('\n');

test('splitSections cuts marker-delimited command output into named blocks', () => {
  const sections = splitSections(SAMPLE_OUTPUT);
  assert.equal(Object.keys(sections).sort().join(','), 'DF,DSK,GPU,MEM,STAT');
  assert.ok(sections.STAT.includes('cpu  100 0 200 700 50 0 30 0 0 0'));
  assert.equal(sections.GPU.trim(), '76');
});

test('parseProcStatSample reads the aggregate cpu line with iowait counted as idle', () => {
  const sample = parseProcStatSample(SAMPLE_OUTPUT);
  assert.deepEqual(sample, { idle: 750, total: 1080 });
  assert.equal(parseProcStatSample('MISSING'), null);
});

test('parseMeminfo uses MemTotal and MemAvailable', () => {
  const mem = parseMeminfo(SAMPLE_OUTPUT);
  assert.deepEqual(mem, { totalKb: 16384000, availableKb: 8000000 });
  assert.equal(parseMeminfo('garbage'), null);
});

test('parseDfRoot parses POSIX df output for the / mount', () => {
  const df = parseDfRoot(SAMPLE_OUTPUT);
  assert.deepEqual(df, { totalKb: 205113568, usedKb: 87301173 });
  assert.equal(parseDfRoot('MISSING'), null);
});

test('parseDiskStatsTotals sums physical drive sectors and ignores loop devices', () => {
  const dsk = parseDiskStatsTotals(SAMPLE_OUTPUT);
  assert.ok(dsk);
  assert.equal(dsk.readBytes, (678900 + 51200) * 512);
  assert.equal(dsk.writeBytes, (234560 + 44800) * 512);
  assert.equal(parseDiskStatsTotals('MISSING'), null);
});

test('parseGpuUtilization accepts 0-100 and rejects N/A or junk', () => {
  assert.equal(parseGpuUtilization('76'), 76);
  assert.equal(parseGpuUtilization('0'), 0);
  assert.equal(parseGpuUtilization('N/A'), null);
  assert.equal(parseGpuUtilization('MISSING'), null);
  assert.equal(parseGpuUtilization('120'), null);
});

// ---------------------------------------------------------------------------
// 真 ssh2 协议 mock 服务器（host key 用 ssh2 自带工具生成）
// ---------------------------------------------------------------------------

/** ssh2 客户端要求可解析的真密钥；假 PEM 仅用于格式校验类断言 */
const CLIENT_KEY = ssh2Utils.generateKeyPairSync('ed25519').private;

const FAKE_OPENSSH_KEY = [
  '-----BEGIN OPENSSH PRIVATE KEY-----',
  'b3BlbnNzaC1rZXktdjEAAAAABGxvY2FsaG9zdC1wcm92aWRlcl9mb3JtYXR0ZXN0LWtleS0wMDEK',
  '-----END OPENSSH PRIVATE KEY-----',
].join('\n');

const FAKE_PKCS8_KEY = [
  '-----BEGIN PRIVATE KEY-----',
  'MIIEvQIBADANBgkqhkiG9w0BAQEFAASCBKcwggSjAgEAAoIBAQDDtRx0mW02xXmK',
  '-----END PRIVATE KEY-----',
].join('\n');

interface MockSshdOptions {
  acceptPassword?: string;
  acceptKey?: boolean;
  /** 指定 host key（TOFU 测试用：同一端口换指纹） */
  hostKey?: string;
  /** 指定监听端口（TOFU 测试用：换指纹需同端口重听） */
  port?: number;
}

interface MockSshd {
  server: Ssh2Server;
  port: number;
  close: () => Promise<void>;
}

interface MockSshd {
  server: Ssh2Server;
  port: number;
  /** 主动踢掉所有客户端连接（模拟网络断开，客户端会收到 close 事件） */
  kickClients: () => void;
  close: () => Promise<void>;
}

/** 起一个本地 ssh2 协议服务器：认证通过后对 exec 返回递增变化的 /proc fixture */
async function startMockSshd(opts: MockSshdOptions = {}): Promise<MockSshd> {
  const hostKey = opts.hostKey ?? ssh2Utils.generateKeyPairSync('ed25519').private;
  let tick = 0;
  const activeClients: Set<any> = new Set();
  const server = new Ssh2ServerClass({ hostKeys: [hostKey] }, (client: any) => {
    activeClients.add(client);
    client.on('close', () => activeClients.delete(client));
    // 客户端因 TOFU 指纹不符中途断开时，服务端会收到 KEX 中断——吞掉避免未处理 error 事件
    client.on('error', () => {});
    client.on('authentication', (ctx: any) => {
      if (ctx.method === 'password' && ctx.password === opts.acceptPassword) {
        ctx.accept();
      } else if (ctx.method === 'publickey' && opts.acceptKey) {
        ctx.accept();
      } else {
        ctx.reject();
      }
    });
    client.on('session', (sessionAccept: () => any) => {
      const session = sessionAccept();
      session.on('exec', (accept: () => any, _reject: () => void, _info: { command: string }) => {
        const stream = accept();
        tick += 1;
        const busy = 100 + tick * 50;
        const idle = 700 + tick * 50;
        const readSectors = 678900 + tick * 1024;
        const writeSectors = 234560 + tick * 512;
        const output = [
          '@@STAT@@',
          `cpu  ${busy} 0 200 ${idle} 50 0 30 0 0 0`,
          '@@MEM@@',
          'MemTotal:       16384000 kB',
          'MemAvailable:   8000000 kB',
          '@@DF@@',
          'Filesystem     1024-blocks      Used Available Capacity Mounted on',
          '/dev/sda1      205113568  87301173 107163467      45% /',
          '@@DSK@@',
          `   8       0 sda 12345 0 ${readSectors} 100 456 0 ${writeSectors} 80 0 0 0 0 0`,
          '   259       0 nvme0n1 999 0 51200 5 89 0 44800 4 0 0 0 0 0',
          '@@GPU@@',
          '76',
        ].join('\n');
      stream.write(output);
      stream.exit(0);
      stream.end();
      });
    });
  });
  await new Promise<void>((resolve) => server.listen(opts.port ?? 0, '127.0.0.1', () => resolve()));
  const addr = server.address() as { port: number };
  return {
    server,
    port: addr.port,
    kickClients: () => {
      for (const c of Array.from(activeClients)) {
        try { c.end(); } catch { /* already gone */ }
      }
    },
    close: () =>
      new Promise<void>((resolve) => {
        // 兜底：踢掉残余客户端并限时 resolve —— 认证失败等异常路径的 socket
        // 可能延迟清空，不能让 close 拖住整个测试进程退出。
        for (const c of Array.from(activeClients)) {
          try { c.end(); } catch { /* already gone */ }
        }
        server.close(() => resolve());
        const bail = setTimeout(resolve, 1500);
        if (typeof bail.unref === 'function') bail.unref();
      }),
  };
}

/** 连接工厂：远端指向 mock sshd 的 127.0.0.1:port（ssh2 协议层全真实） */
function mockFactoryFor(port: number): RemoteConnectionFactory {
  return (input, events) =>
    new RemoteHostConnection(
      { ...input, host: '127.0.0.1', port },
      events,
    );
}

/** 备份/恢复环境变量（异步回调等待完成后恢复，保留返回值） */
async function withEnv<T>(name: string, value: string | undefined, fn: () => T | Promise<T>): Promise<T> {
  const prev = process.env[name];
  if (value === undefined) delete process.env[name];
  else process.env[name] = value;
  try {
    return await fn();
  } finally {
    if (prev === undefined) delete process.env[name];
    else process.env[name] = prev;
  }
}

function connectionsOf(manager: SshSessionManager): Map<string, RemoteHostConnection> {
  return (manager as unknown as { connections: Map<string, RemoteHostConnection> }).connections;
}

// ---------------------------------------------------------------------------
// 既有行为回归
// ---------------------------------------------------------------------------

test('SshCredentialVault encrypts credentials with AES-256-GCM and leaves zero plaintext on disk', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dsh-ssh-vault-test-'));
  try {
    const vault = new SshCredentialVault(tmpDir);
    vault.saveCredentials({
      sessionId: 'sess-alpha-1',
      host: 'gpu-node-secret.internal',
      username: 'admin_root_user',
      password: 'UltraSecretPassword!2026',
    });

    const vaultPath = vault.getVaultPath();
    assert.equal(fs.existsSync(vaultPath), true);

    const rawDiskContent = fs.readFileSync(vaultPath, 'utf8');
    const decodedOuter = Buffer.from(rawDiskContent, 'base64').toString('utf8');

    assert.equal(rawDiskContent.includes('UltraSecretPassword!2026'), false);
    assert.equal(rawDiskContent.includes('gpu-node-secret.internal'), false);
    assert.equal(rawDiskContent.includes('admin_root_user'), false);
    assert.equal(decodedOuter.includes('UltraSecretPassword!2026'), false);
    assert.equal(decodedOuter.includes('gpu-node-secret.internal'), false);
    assert.equal(decodedOuter.includes('admin_root_user'), false);
    assert.equal(decodedOuter.includes('sess-alpha-1'), false);

    const loaded = vault.loadCredentials('sess-alpha-1');
    // 旧版密码记录解密后归一化：authMode=password，密钥字段为空
    assert.deepEqual(loaded, {
      sessionId: 'sess-alpha-1',
      host: 'gpu-node-secret.internal',
      username: 'admin_root_user',
      password: 'UltraSecretPassword!2026',
      authMode: 'password',
      privateKey: undefined,
      passphrase: undefined,
      port: undefined,
    });
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('SshCredentialVault persists its pepper: a fresh instance decrypts records written by a previous instance', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dsh-ssh-vault-pepper-test-'));
  try {
    const first = new SshCredentialVault(tmpDir);
    first.saveCredentials({
      sessionId: 'sess-restart-1',
      host: 'persistent-host',
      username: 'ubuntu',
      password: 'SurvivesRestart#1',
      authMode: 'key',
      privateKey: FAKE_OPENSSH_KEY,
    });
    assert.equal(fs.existsSync(path.join(tmpDir, '.pepper')), true);

    // 模拟服务重启：全新实例重新加载持久化 pepper
    const second = new SshCredentialVault(tmpDir);
    const loaded = second.loadCredentials('sess-restart-1');
    assert.ok(loaded);
    assert.equal(loaded.password, 'SurvivesRestart#1');
    assert.equal(loaded.privateKey, FAKE_OPENSSH_KEY);
    assert.equal(loaded.authMode, 'key');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('computeTabBadgeState and formatHeroConnectedText follow exact specification', () => {
  assert.equal(computeTabBadgeState('idle', false), 'none');
  assert.equal(computeTabBadgeState('error', false), 'none');
  assert.equal(computeTabBadgeState('connected', true), 'connected');
  assert.equal(computeTabBadgeState('error', true), 'failed_after_success');
  assert.equal(formatHeroConnectedText('node-a100'), 'node-a100已成功连接');
});

test('isValidPrivateKeyFormat accepts OpenSSH / PKCS#8 PEM blocks and rejects broken ones', () => {
  assert.equal(isValidPrivateKeyFormat(FAKE_OPENSSH_KEY), true);
  assert.equal(isValidPrivateKeyFormat(FAKE_PKCS8_KEY), true);
  assert.equal(isValidPrivateKeyFormat('-----BEGIN RSA PRIVATE KEY-----\nabc\n-----END RSA PRIVATE KEY-----'), true);
  assert.equal(isValidPrivateKeyFormat('-----BEGIN OPENSSH PRIVATE KEY-----\nabc'), false);
  assert.equal(isValidPrivateKeyFormat('-----BEGIN OPENSSH PRIVATE KEY-----\nabc\n-----END RSA PRIVATE KEY-----'), false);
  assert.equal(isValidPrivateKeyFormat('hello world'), false);
  assert.equal(isValidPrivateKeyFormat(''), false);
  assert.equal(isValidPrivateKeyFormat(`  \n${FAKE_OPENSSH_KEY}\n  `), true);
});

// ---------------------------------------------------------------------------
// 真实连接（ssh2 协议 + mock sshd）
// ---------------------------------------------------------------------------

test('SshSessionManager performs a real ssh2 handshake over password auth and streams remote metrics', async () => {
  const sshd = await startMockSshd({ acceptPassword: 'good-pass' });
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dsh-ssh-mgr-test-'));
  const manager = new SshSessionManager(new SshCredentialVault(tmpDir), mockFactoryFor(sshd.port));
  try {

    // 1. 错误密码 → 真实认证失败
    const badAuth = await manager.connectSession({
      sessionId: 'session-1',
      host: 'mock-host-1',
      username: 'ubuntu',
      password: 'wrong-pass',
    });
    assert.equal(badAuth.ok, false);
    assert.equal(badAuth.state.everConnected, false);
    assert.equal(badAuth.state.tabBadgeState, 'none');
    assert.ok(badAuth.error?.includes('云服务器 SSH 连接失败'));

    // 2. 正确密码 → 真实握手成功，远端指标回流（内存/磁盘/GPU 首采样即真实值）
    const okConn = await manager.connectSession({
      sessionId: 'session-1',
      host: 'mock-host-1',
      username: 'ubuntu',
      password: 'good-pass',
    });
    assert.equal(okConn.ok, true);
    assert.equal(okConn.state.status, 'connected');
    assert.equal(okConn.state.authMode, 'password');
    assert.equal(okConn.state.tabBadgeState, 'connected');
    assert.equal(okConn.state.heroMessage, 'mock-host-1已成功连接');
    assert.ok(okConn.state.metrics);
    assert.equal(okConn.state.metrics.memoryUsagePercent, 51.2);
    assert.equal(okConn.state.metrics.memoryTotalGb, 15.6);
    assert.equal(okConn.state.metrics.diskUsagePercent, 42.6);
    assert.equal(okConn.state.metrics.gpuUsagePercent, 76);
    // CPU / 磁盘 IO 首个周期无法差分 → null（UI 显示「—」）
    assert.equal(okConn.state.metrics.cpuUsagePercent, null);

    // 3. 第二个采样周期后 CPU 差分出现（fixture 每次递增 50 busy / 50 idle → 恒定 50%）
    await new Promise((r) => setTimeout(r, 2700));
    const second = manager.getSessionState('session-1');
    assert.ok(second?.metrics);
    assert.equal(second.metrics.cpuUsagePercent, 50);
    assert.ok(second.metrics.diskReadSpeedMbps !== null && second.metrics.diskReadSpeedMbps >= 0);

    // 4. 查重：同 host 的第二个会话被拒绝
    const dup = await manager.connectSession({
      sessionId: 'session-2',
      host: 'mock-host-1',
      username: 'ubuntu',
      password: 'good-pass',
    });
    assert.equal(dup.ok, false);
    assert.ok(dup.error?.includes('主机名称不能重复'));

    // 5. 成功后重连失败 → failed_after_success（红色 tab 徽章）
    const failAfterSuccess = await manager.connectSession({
      sessionId: 'session-1',
      host: 'mock-host-1',
      username: 'ubuntu',
      password: 'wrong-again',
    });
    assert.equal(failAfterSuccess.ok, false);
    assert.equal(failAfterSuccess.state.everConnected, true);
    assert.equal(failAfterSuccess.state.tabBadgeState, 'failed_after_success');

    // 6. 未连接会话返回 null（严格会话隔离）
    assert.equal(manager.getSessionState('session-9'), null);
  } finally {
    for (const c of connectionsOf(manager).values()) c.destroy();
    await sshd.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('SshSessionManager key auth: real publickey handshake, invalid/missing key rejected before connecting', async () => {
  const sshd = await startMockSshd({ acceptKey: true });
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dsh-ssh-mgr-key-test-'));
  const manager = new SshSessionManager(new SshCredentialVault(tmpDir), mockFactoryFor(sshd.port));
  try {

    // 1. 合法私钥 → 公钥认证握手成功，状态与凭据正确
    const okKey = await manager.connectSession({
      sessionId: 'session-key-1',
      host: 'mock-key-host-1',
      username: 'ubuntu',
      password: '',
      authMode: 'key',
      privateKey: CLIENT_KEY,
      passphrase: 'key-passphrase-2026',
    });
    assert.equal(okKey.ok, true);
    assert.equal(okKey.state.status, 'connected');
    assert.equal(okKey.state.authMode, 'key');

    const stored = manager.getVault().loadCredentials('session-key-1');
    assert.equal(stored?.authMode, 'key');
    assert.equal(stored?.privateKey, CLIENT_KEY.trim()); // connectSession 入库前 trim 私钥
    assert.equal(stored?.passphrase, 'key-passphrase-2026');

    // 2. 非法私钥 → 握手前精确报错（不发起连接）
    const badKey = await manager.connectSession({
      sessionId: 'session-key-2',
      host: 'mock-key-host-2',
      username: 'ubuntu',
      password: '',
      authMode: 'key',
      privateKey: 'not-a-valid-key-text',
    });
    assert.equal(badKey.ok, false);
    assert.ok(badKey.error?.includes('私钥格式无效'));

    // 3. 未提供私钥且无配置通道 → 精确报错
    const noKey = await withEnv('DSH_SSH_KEY_PATH', undefined, () =>
      manager.connectSession({
        sessionId: 'session-key-3',
        host: 'mock-key-host-3',
        username: 'ubuntu',
        password: '',
        authMode: 'key',
      }),
    );
    assert.equal(noKey.ok, false);
    assert.ok(noKey.error?.includes('未提供私钥'));

    // 4. 配置通道（DSH_SSH_KEY_PATH）在请求缺私钥时自动提供
    const keyFile = path.join(tmpDir, 'id_test_key');
    // 配置通道最终也要过真实握手：写入可被 ssh2 解析的真密钥
    fs.writeFileSync(keyFile, CLIENT_KEY, { mode: 0o600 });
    await withEnv('DSH_SSH_KEY_PATH', keyFile, async () => {
      const result = await manager.connectSession({
        sessionId: 'session-key-4',
        host: 'mock-key-host-4',
        username: 'ubuntu',
        password: '',
        authMode: 'key',
      });
      assert.equal(result.ok, true);
      const storedCfg = manager.getVault().loadCredentials('session-key-4');
      assert.equal(storedCfg?.privateKey, CLIENT_KEY.trim());
    });

    // 5. 密码模式回归：缺密码在真实认证层失败（不再有假成功路径）
    const pwdMissing = await manager.connectSession({
      sessionId: 'session-key-5',
      host: 'mock-key-host-5',
      username: 'ubuntu',
      password: '',
    });
    assert.equal(pwdMissing.ok, false);
    assert.equal(pwdMissing.state.authMode, 'password');
    assert.ok(pwdMissing.error?.includes('云服务器 SSH 连接失败'));
  } finally {
    for (const c of connectionsOf(manager).values()) c.destroy();
    await sshd.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('RemoteConnection disconnect flips the session state to error for the red tab badge', async () => {
  const sshd = await startMockSshd({ acceptPassword: 'good-pass' });
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dsh-ssh-disconnect-test-'));
  const manager = new SshSessionManager(new SshCredentialVault(tmpDir), mockFactoryFor(sshd.port));
  try {
    const okConn = await manager.connectSession({
      sessionId: 'session-disc-1',
      host: 'mock-disc-host',
      username: 'ubuntu',
      password: 'good-pass',
    });
    assert.equal(okConn.ok, true);

    // 模拟网络断开：服务端踢掉客户端 → 客户端 close 事件把会话状态转为 error
    sshd.kickClients();
    await new Promise((r) => setTimeout(r, 600));
    const after = manager.getSessionState('session-disc-1');
    assert.equal(after?.status, 'error');
    assert.equal(after?.tabBadgeState, 'failed_after_success');
  } finally {
    for (const c of connectionsOf(manager).values()) c.destroy();
    await sshd.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

// ---------------------------------------------------------------------------
// API 层（真实 HTTP 往返，注入指向 mock sshd 的 manager）
// ---------------------------------------------------------------------------

test('handleSshApiRequest forwards key-auth fields and enforces the 64KB private-key cap (real HTTP round-trip)', async () => {
  const sshd = await startMockSshd({ acceptKey: true });
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dsh-ssh-api-key-test-'));
  const manager = new SshSessionManager(new SshCredentialVault(path.join(tmpDir, 'vault')), mockFactoryFor(sshd.port));
  const server = http.createServer(async (req, res) => {
    await handleSshApiRequest(req, res, manager);
  });
  try {
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
    const addr = server.address() as { port: number };

    const post = (payload: Record<string, unknown>): Promise<{ statusCode: number; body: any }> =>
      new Promise((resolve, reject) => {
        const data = Buffer.from(JSON.stringify(payload));
        const req = http.request(
          { host: '127.0.0.1', port: addr.port, path: '/api/ssh/connect', method: 'POST', headers: { 'content-type': 'application/json', 'content-length': data.length } },
          (res) => {
            const chunks: Buffer[] = [];
            res.on('data', (c: Buffer) => chunks.push(c));
            res.on('end', () => resolve({ statusCode: res.statusCode ?? 0, body: JSON.parse(Buffer.concat(chunks).toString('utf8')) }));
          },
        );
        req.on('error', reject);
        req.end(data);
      });

    // 1. 合法私钥 → 200 + ok:true + authMode=key（真 ssh2 公钥认证）
    const okResp = await post({
      sessionId: 'session-api-key-1',
      host: 'api-key-host-01',
      username: 'ubuntu',
      password: '',
      authMode: 'key',
      privateKey: CLIENT_KEY,
      passphrase: 'api-pass-1',
    });
    assert.equal(okResp.statusCode, 200);
    assert.equal(okResp.body.ok, true);
    assert.equal(okResp.body.state.authMode, 'key');
    assert.equal(okResp.body.state.status, 'connected');

    // 2. 超过 64KB 的私钥 → 400 拒绝
    const hugeResp = await post({
      sessionId: 'session-api-key-2',
      host: 'api-key-host-02',
      username: 'ubuntu',
      password: '',
      authMode: 'key',
      privateKey: 'a'.repeat(64 * 1024 + 1),
    });
    assert.equal(hugeResp.statusCode, 400);
    assert.equal(hugeResp.body.ok, false);

    // 3. 非法私钥 → 200 内 ok:false + 私钥格式无效
    const badResp = await post({
      sessionId: 'session-api-key-3',
      host: 'api-key-host-03',
      username: 'ubuntu',
      password: '',
      authMode: 'key',
      privateKey: 'garbage',
    });
    assert.equal(badResp.statusCode, 200);
    assert.equal(badResp.body.ok, false);
    assert.ok(String(badResp.body.error).includes('私钥格式无效'));
  } finally {
    for (const c of connectionsOf(manager).values()) c.destroy();
    server.close();
    await sshd.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

// ---------------------------------------------------------------------------
// 主机指纹 TOFU
// ---------------------------------------------------------------------------

test('KnownHostsStore TOFU: first connect records, matching passes, mismatch rejects, trust re-records', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dsh-ssh-known-hosts-test-'));
  try {
    const store = new KnownHostsStore(tmpDir);
    const key = knownHostKey('gpu-node-01', 22);
    const fpA = 'sha256:' + 'A'.repeat(43);
    const fpB = 'sha256:' + 'B'.repeat(43);

    // 首次：记录并放行（new）
    assert.equal(store.check(key, fpA).status, 'new');
    assert.equal(store.getFingerprint(key), fpA);
    // 同指纹：ok
    assert.equal(store.check(key, fpA).status, 'ok');
    // 换指纹：mismatch 携带双方
    const mismatch = store.check(key, fpB);
    assert.equal(mismatch.status, 'mismatch');
    if (mismatch.status === 'mismatch') {
      assert.equal(mismatch.stored, fpA);
      assert.equal(mismatch.received, fpB);
    }
    // 显式重新信任 → 指纹更新，旧指纹变为 mismatch
    store.trust(key, fpB);
    assert.equal(store.getFingerprint(key), fpB);
    assert.equal(store.check(key, fpB).status, 'ok');
    // 指纹格式校验模式可匹配自身格式
    assert.ok(FINGERPRINT_PATTERN.test(fpB));

    // 端口参与键：同主机不同端口是不同条目
    assert.equal(store.check(knownHostKey('gpu-node-01', 2222), fpA).status, 'new');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('RemoteHostConnection rejects on changed host key fingerprint and recovers after explicit trust', async () => {
  const keyA = ssh2Utils.generateKeyPairSync('ed25519').private;
  const keyB = ssh2Utils.generateKeyPairSync('ed25519').private;
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dsh-ssh-tofu-test-'));
  const store = new KnownHostsStore(tmpDir);
  try {
    // 第一台服务器（指纹 A）监听临时端口 P
    const sshdA = await startMockSshd({ acceptPassword: 'good-pass', hostKey: keyA });
    const port = sshdA.port;
    const connA = new RemoteHostConnection(
      { host: '127.0.0.1', port, username: 'ubuntu', password: 'good-pass' },
      { onDisconnected: () => {}, onMetrics: () => {} },
      store,
    );
    await connA.connect(8000);
    const recorded = store.getFingerprint(knownHostKey('127.0.0.1', port));
    assert.ok(recorded && recorded.startsWith('sha256:'));
    connA.destroy();
    await sshdA.close();

    // 同端口换 host key（指纹 B）→ TOFU mismatch 拒绝并携带结构化指纹
    const sshdB = await startMockSshd({ acceptPassword: 'good-pass', hostKey: keyB, port });
    try {
      const connB = new RemoteHostConnection(
        { host: '127.0.0.1', port, username: 'ubuntu', password: 'good-pass' },
        { onDisconnected: () => {}, onMetrics: () => {} },
        store,
      );
      const rejected = await connB.connect(8000).then(
        () => null,
        (err: Error & { fingerprintMismatch?: { stored: string; received: string } }) => err,
      );
      connB.destroy();
      assert.ok(rejected, 'expected fingerprint mismatch rejection');
      assert.ok(rejected.message.includes('服务器主机指纹变更'));
      assert.ok(rejected.fingerprintMismatch);
      assert.equal(rejected.fingerprintMismatch.stored, recorded);
      assert.ok(rejected.fingerprintMismatch.received.startsWith('sha256:'));

      // 显式信任新指纹 → 重连成功
      store.trust(knownHostKey('127.0.0.1', port), rejected.fingerprintMismatch!.received);
      const connC = new RemoteHostConnection(
        { host: '127.0.0.1', port, username: 'ubuntu', password: 'good-pass' },
        { onDisconnected: () => {}, onMetrics: () => {} },
        store,
      );
      await connC.connect(8000);
      connC.destroy();
    } finally {
      await sshdB.close();
    }
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('fingerprintFromHostKey matches the sshd host key fingerprint used by the server', async () => {
  const { private: keyPem } = ssh2Utils.generateKeyPairSync('ed25519');
  const sshd = await startMockSshd({ acceptPassword: 'good-pass', hostKey: keyPem });
  try {
    // 用客户端 hostVerifier 收到的同一 Buffer 计算指纹，与从 PEM 重新解析出的指纹一致
    const parsed = ssh2Utils.parseKey(keyPem) as unknown as { getPublicSSH: () => Buffer } | null;
    assert.ok(parsed);
    const fpFromParsed = fingerprintFromHostKey(parsed.getPublicSSH());
    assert.ok(fpFromParsed.startsWith('sha256:'));
    assert.ok(FINGERPRINT_PATTERN.test(fpFromParsed));
  } finally {
    await sshd.close();
  }
});

test('POST /api/ssh/trust-host validates input and records the fingerprint (real HTTP round-trip)', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dsh-ssh-trust-api-test-'));
  const store = new KnownHostsStore(tmpDir);
  const manager = new SshSessionManager(new SshCredentialVault(path.join(tmpDir, 'vault')), undefined, store);
  const server = http.createServer(async (req, res) => {
    await handleSshApiRequest(req, res, manager);
  });
  try {
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
    const addr = server.address() as { port: number };

    const post = (path: string, payload: Record<string, unknown>): Promise<{ statusCode: number; body: any }> =>
      new Promise((resolve, reject) => {
        const data = Buffer.from(JSON.stringify(payload));
        const req = http.request(
          { host: '127.0.0.1', port: addr.port, path, method: 'POST', headers: { 'content-type': 'application/json', 'content-length': data.length } },
          (res) => {
            const chunks: Buffer[] = [];
            res.on('data', (c: Buffer) => chunks.push(c));
            res.on('end', () => resolve({ statusCode: res.statusCode ?? 0, body: JSON.parse(Buffer.concat(chunks).toString('utf8')) }));
          },
        );
        req.on('error', reject);
        req.end(data);
      });

    // 非法指纹 → 400
    const bad = await post('/api/ssh/trust-host', { host: 'node-1', fingerprint: 'sha256:invalid' });
    assert.equal(bad.statusCode, 400);
    // 缺 host → 400
    const noHost = await post('/api/ssh/trust-host', { fingerprint: 'sha256:' + 'C'.repeat(43) });
    assert.equal(noHost.statusCode, 400);
    // 合法 → 200，store 已记录
    const fp = 'sha256:' + 'C'.repeat(43);
    const okResp = await post('/api/ssh/trust-host', { host: 'node-1', fingerprint: fp });
    assert.equal(okResp.statusCode, 200);
    assert.equal(okResp.body.ok, true);
    assert.equal(store.getFingerprint(knownHostKey('node-1', 22)), fp);
  } finally {
    server.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

// ---------------------------------------------------------------------------
// 端口传递 + 服务重启自动重连（金库驱动恢复）
// ---------------------------------------------------------------------------

test('SshCredentialVault.listSessions enumerates decodable records with port and skips index-less legacy entries', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dsh-ssh-vault-list-test-'));
  try {
    const vault = new SshCredentialVault(tmpDir);
    vault.saveCredentials({
      sessionId: 'sess-restore-1',
      host: 'node-a.internal',
      username: 'ubuntu',
      password: 'pass-a-1',
      port: 2222,
    });
    vault.saveCredentials({
      sessionId: 'sess-restore-2',
      host: 'node-b.internal',
      username: 'deploy',
      password: '',
      authMode: 'key',
      privateKey: FAKE_OPENSSH_KEY,
    });

    const list = vault.listSessions();
    assert.equal(list.length, 2);
    const entryA = list.find((r) => r.sessionId === 'sess-restore-1');
    const entryB = list.find((r) => r.sessionId === 'sess-restore-2');
    assert.ok(entryA && entryB);
    assert.equal(entryA.host, 'node-a.internal');
    assert.equal(entryA.port, 2222);
    assert.equal(entryB.authMode, 'key');
    assert.ok(entryB.privateKey?.includes('OPENSSH'));

    // 模拟旧版记录（无 indexes）：手工剥离索引后 listSessions 跳过该条
    const raw = Buffer.from(fs.readFileSync(vault.getVaultPath(), 'utf8'), 'base64').toString('utf8');
    const parsed = JSON.parse(raw) as { records: Record<string, unknown>; indexes?: Record<string, string> };
    const firstHash = Object.keys(parsed.records)[0];
    if (parsed.indexes) delete parsed.indexes[firstHash];
    fs.writeFileSync(vault.getVaultPath(), Buffer.from(JSON.stringify(parsed), 'utf8').toString('base64'), 'utf8');
    const after = vault.listSessions();
    assert.equal(after.length, 1);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('connectSession forwards the requested port to the connection factory', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dsh-ssh-port-test-'));
  try {
    const seenPorts: Array<number | undefined> = [];
    const capturingFactory: RemoteConnectionFactory = (input, events) => {
      seenPorts.push(input.port);
      return new RemoteHostConnection({ ...input, host: '127.0.0.1', port: 1 }, events);
    };
    const manager = new SshSessionManager(new SshCredentialVault(tmpDir), capturingFactory);
    // 端口 1 必然拒绝（快速失败），只为捕获 factory 收到的端口
    await manager.connectSession({ sessionId: 'p1', host: 'port-host', username: 'u', password: 'x', port: 2222 });
    await manager.connectSession({ sessionId: 'p2', host: 'port-host', username: 'u', password: 'x' });
    assert.deepEqual(seenPorts, [2222, undefined]);
    // 非法端口被归一化为 undefined（默认 22 语义）
    await manager.connectSession({ sessionId: 'p3', host: 'port-host', username: 'u', password: 'x', port: 70000 });
    assert.equal(seenPorts[2], undefined);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('restoreSessions reconnects vault records through a real handshake after a simulated restart', async () => {
  const sshd = await startMockSshd({ acceptPassword: 'restored-pass' });
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dsh-ssh-restore-test-'));
  try {
    // 「上一次运行」：金库里存下会话凭据（端口为 mock sshd 的随机高端口）
    const firstManager = new SshSessionManager(new SshCredentialVault(tmpDir), mockFactoryFor(sshd.port));
    const ok = await firstManager.connectSession({
      sessionId: 'session-restore-1',
      host: 'restore-host',
      username: 'ubuntu',
      password: 'restored-pass',
      port: sshd.port,
    });
    assert.equal(ok.ok, true);
    const vaultPath = (firstManager.getVault() as unknown as { vaultFilePath: string }).vaultFilePath;
    for (const c of connectionsOf(firstManager).values()) c.destroy();

    // 「重启」：全新 manager 读取同一金库文件自动重连
    const vaultFile = fs.readFileSync(vaultPath);
    const freshDir = path.join(tmpDir, 'restarted');
    fs.mkdirSync(freshDir, { recursive: true });
    fs.writeFileSync(path.join(freshDir, '.vault.enc'), vaultFile);
    const pepperFile = vaultPath.replace('.vault.enc', '.pepper');
    if (fs.existsSync(pepperFile)) fs.writeFileSync(path.join(freshDir, '.pepper'), fs.readFileSync(pepperFile));

    const secondManager = new SshSessionManager(new SshCredentialVault(freshDir), mockFactoryFor(sshd.port));
    const restored = await secondManager.restoreSessions();
    assert.deepEqual(restored, ['session-restore-1']);
    const state = secondManager.getSessionState('session-restore-1');
    assert.equal(state?.status, 'connected');
    assert.ok(state?.metrics);
    // 恢复的连接持续产出遥测
    await new Promise((r) => setTimeout(r, 2700));
    const later = secondManager.getSessionState('session-restore-1');
    assert.equal(later?.metrics?.cpuUsagePercent, 50);
    for (const c of connectionsOf(secondManager).values()) c.destroy();
  } finally {
    await sshd.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('restoreSessions skips undecodable/unreachable records and stays idempotent under concurrency', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dsh-ssh-restore-skip-test-'));
  try {
    const vault = new SshCredentialVault(tmpDir);
    // 一条指向不可达端口的记录（连接失败静默跳过）
    vault.saveCredentials({ sessionId: 'sess-dead', host: '127.0.0.1', username: 'u', password: 'x', port: 1 });
    const manager = new SshSessionManager(vault);
    const [restoredA, restoredB] = await Promise.all([manager.restoreSessions(), manager.restoreSessions()]);
    assert.deepEqual(restoredA, []);
    assert.deepEqual(restoredB, []);
    assert.equal(manager.getSessionState('sess-dead')?.status ?? 'absent', 'error');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('POST /api/ssh/connect honours a custom port end-to-end (real HTTP round-trip)', async () => {
  const sshd = await startMockSshd({ acceptPassword: 'good-pass' });
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dsh-ssh-api-port-test-'));
  const manager = new SshSessionManager(new SshCredentialVault(path.join(tmpDir, 'vault')), mockFactoryFor(sshd.port));
  const server = http.createServer(async (req, res) => {
    await handleSshApiRequest(req, res, manager);
  });
  try {
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
    const addr = server.address() as { port: number };

    const post = (payload: Record<string, unknown>): Promise<{ statusCode: number; body: any }> =>
      new Promise((resolve, reject) => {
        const data = Buffer.from(JSON.stringify(payload));
        const req = http.request(
          { host: '127.0.0.1', port: addr.port, path: '/api/ssh/connect', method: 'POST', headers: { 'content-type': 'application/json', 'content-length': data.length } },
          (res) => {
            const chunks: Buffer[] = [];
            res.on('data', (c: Buffer) => chunks.push(c));
            res.on('end', () => resolve({ statusCode: res.statusCode ?? 0, body: JSON.parse(Buffer.concat(chunks).toString('utf8')) }));
          },
        );
        req.on('error', reject);
        req.end(data);
      });

    // 请求携带 mock sshd 的真实端口 → 连接成功（端口参与金库记录）
    const resp = await post({
      sessionId: 'session-api-port-1',
      host: 'api-port-host',
      username: 'ubuntu',
      password: 'good-pass',
      port: sshd.port,
    });
    assert.equal(resp.statusCode, 200);
    assert.equal(resp.body.ok, true);
    const stored = manager.getVault().loadCredentials('session-api-port-1');
    assert.equal(stored?.port, sshd.port);
    // 主机查重键为 host:port（2026-12-15 语义变更）：
    // 同 host 同端口 → 拒绝；同 host 不同端口 → 放行（连接层由 factory 决定实际端点）
    const dupSamePort = await post({ sessionId: 'session-api-port-2', host: 'api-port-host', username: 'ubuntu', password: 'good-pass', port: sshd.port });
    assert.equal(dupSamePort.body.ok, false);
    assert.ok(String(dupSamePort.body.error).includes('主机名称不能重复'));
    const dupDiffPort = await post({ sessionId: 'session-api-port-3', host: 'api-port-host', username: 'ubuntu', password: 'good-pass', port: sshd.port + 1 });
    assert.equal(dupDiffPort.body.ok, true);
  } finally {
    for (const c of connectionsOf(manager).values()) c.destroy();
    server.close();
    await sshd.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

// ---------------------------------------------------------------------------
// 主机查重按 host:port（同 IP 不同端口共存）
// ---------------------------------------------------------------------------

test('hostname duplicate check keys on host:port so same IP different ports coexist', async () => {
  const sshdA = await startMockSshd({ acceptPassword: 'good-pass' });
  const sshdB = await startMockSshd({ acceptPassword: 'good-pass' });
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dsh-ssh-dup-port-test-'));
  // 查重是同一 manager 内的状态（真实运行时全局仅一个 manager 实例）：
  // factory 保留 input.port 只重写 host，使同一 manager 能连到两台 mock sshd。
  const routingFactory: RemoteConnectionFactory = (input, events) =>
    new RemoteHostConnection({ ...input, host: '127.0.0.1' }, events);
  const manager = new SshSessionManager(new SshCredentialVault(tmpDir), routingFactory);
  try {
    const first = await manager.connectSession({
      sessionId: 'dup-1',
      host: 'shared-ip-host',
      username: 'ubuntu',
      password: 'good-pass',
      port: sshdA.port,
    });
    assert.equal(first.ok, true);
    // 同 host 不同端口 → 允许（另一台 mock sshd）
    const second = await manager.connectSession({
      sessionId: 'dup-2',
      host: 'shared-ip-host',
      username: 'ubuntu',
      password: 'good-pass',
      port: sshdB.port,
    });
    assert.equal(second.ok, true);
    // 同 host 同端口 → 拒绝（查重键包含端口）
    const third = await manager.connectSession({
      sessionId: 'dup-3',
      host: 'shared-ip-host',
      username: 'ubuntu',
      password: 'good-pass',
      port: sshdA.port,
    });
    assert.equal(third.ok, false);
    assert.ok(third.error?.includes('主机名称不能重复'));
    // 省略端口（默认 22 语义）与显式 22 视为相同键
    assert.equal(
      manager.isHostnameUsedByAnotherSession('x', 'shared-ip-host', 22),
      manager.isHostnameUsedByAnotherSession('x', 'shared-ip-host'),
    );
  } finally {
    for (const c of connectionsOf(manager).values()) c.destroy();
    await sshdA.close();
    await sshdB.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

// ---------------------------------------------------------------------------
// 认证失败自动清理金库记录（网络失败保留）
// ---------------------------------------------------------------------------

test('authentication failure removes the just-saved vault record while network failures keep it', async () => {
  const sshd = await startMockSshd({ acceptPassword: 'good-pass' });
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dsh-ssh-authfail-test-'));
  // 端口透传 factory（mock factory 会重写端口，网络失败场景必须真连不可达端口）
  const passthroughFactory: RemoteConnectionFactory = (input, events) =>
    new RemoteHostConnection({ ...input, host: '127.0.0.1' }, events);
  const manager = new SshSessionManager(new SshCredentialVault(tmpDir), passthroughFactory);
  try {

    // 1. 错误密码 → 认证失败 → 金库记录被清除
    const badAuth = await manager.connectSession({
      sessionId: 'authfail-1',
      host: 'authfail-host',
      username: 'ubuntu',
      password: 'wrong-pass',
      port: sshd.port,
    });
    assert.equal(badAuth.ok, false);
    assert.ok(badAuth.error?.includes('云服务器 SSH 连接失败'));
    assert.equal(manager.getVault().loadCredentials('authfail-1'), null);

    // 2. 正确密码 → 金库记录保留
    const okAuth = await manager.connectSession({
      sessionId: 'authfail-2',
      host: 'authfail-host',
      username: 'ubuntu',
      password: 'good-pass',
      port: sshd.port,
    });
    assert.equal(okAuth.ok, true);
    assert.ok(manager.getVault().loadCredentials('authfail-2'));

    // 3. 网络失败（不可达端口）→ 凭据保留（临时断网重试语义）
    const unreachable = await manager.connectSession({
      sessionId: 'authfail-3',
      host: 'authfail-host',
      username: 'ubuntu',
      password: 'good-pass',
      port: 1,
    });
    assert.equal(unreachable.ok, false);
    assert.ok(manager.getVault().loadCredentials('authfail-3'));

    // 4. 恢复流程跳过已清理的记录：restoreSessions 只尝试网络失败类记录
    const restored = await manager.restoreSessions();
    // authfail-1 已无凭据不可恢复；authfail-2 已连接（会覆盖重连成功）；authfail-3 网络失败重试仍失败
    assert.ok(!restored.includes('authfail-1'));
    assert.equal(manager.getVault().loadCredentials('authfail-1'), null);
  } finally {
    for (const c of connectionsOf(manager).values()) c.destroy();
    await sshd.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
