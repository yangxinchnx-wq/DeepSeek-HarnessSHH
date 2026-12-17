/**
 * RemoteHostConnection — 基于 ssh2 的真实远端连接与遥测采集。
 *
 * 连接：ssh2 Client（密码或私钥认证），ready/close/error 事件驱动状态迁移。
 * 遥测：每连接独立采样循环（默认 2.5s），单次 exec 复合命令读取远端
 * /proc/stat、/proc/meminfo、df -kP /、/proc/diskstats 与 nvidia-smi，
 * 跨采样周期做 CPU / 磁盘 IO 差分（窗口即采样间隔，客户端计时）。
 * 指标不可用时返回 null（UI 显示「—」），不再编造数值。
 *
 * 解析器均为纯函数，可独立单测。
 */
import crypto from 'node:crypto';
import ssh2Default from 'ssh2';
import type { Client as Ssh2Client, ConnectConfig } from 'ssh2';
import { KnownHostsStore, fingerprintFromHostKey, knownHostKey } from './known-hosts.ts';

const { Client } = ssh2Default as { Client: new () => Ssh2Client };

export interface SshServerMetrics {
  cpuUsagePercent: number | null;
  gpuUsagePercent: number | null;
  memoryUsagePercent: number | null;
  memoryUsedGb: number | null;
  memoryTotalGb: number | null;
  diskUsagePercent: number | null;
  diskUsedGb: number | null;
  diskTotalGb: number | null;
  diskReadSpeedMbps: number | null;
  diskWriteSpeedMbps: number | null;
  updatedAt: number;
}

export interface RemoteHostAuthInput {
  host: string;
  port?: number;
  username: string;
  password?: string;
  privateKey?: string;
  passphrase?: string;
}

export interface RemoteHostEvents {
  /** 连接层状态变化：ready 后断开 / 出错时回调（每次状态迁移最多一次） */
  onDisconnected: (errorMessage: string) => void;
  /** 每次成功采样后的最新指标 */
  onMetrics: (metrics: SshServerMetrics) => void;
}

export const SSH_SAMPLE_COMMAND = [
  "echo '@@STAT@@'; cat /proc/stat 2>/dev/null || echo MISSING;",
  "echo '@@MEM@@'; cat /proc/meminfo 2>/dev/null || echo MISSING;",
  "echo '@@DF@@'; df -kP / 2>/dev/null || echo MISSING;",
  "echo '@@DSK@@'; cat /proc/diskstats 2>/dev/null || echo MISSING;",
  "echo '@@GPU@@'; (nvidia-smi --query-gpu=utilization.gpu --format=csv,noheader,nounits 2>/dev/null | head -n 1) || echo N/A;",
].join('\n');

/** 按 '@@NAME@@' 行把命令输出切成段落 */
export function splitSections(output: string): Record<string, string> {
  const sections: Record<string, string> = {};
  let current = '';
  const lines = output.split('\n');
  for (const line of lines) {
    const m = /^@@([A-Z0-9]+)@@\s*$/.exec(line.trim());
    if (m) {
      current = m[1];
      sections[current] = '';
      continue;
    }
    if (current) sections[current] += (sections[current] ? '\n' : '') + line;
  }
  return sections;
}

/** /proc/stat 首行 cpu 汇总样本（idle 含 iowait，与 vmstat 口径一致） */
export function parseProcStatSample(block: string): { idle: number; total: number } | null {
  const line = block.split('\n').find((l) => l.trim().startsWith('cpu '));
  if (!line) return null;
  const parts = line.trim().split(/\s+/).slice(1).map(Number);
  if (parts.length < 4 || parts.some((n) => !Number.isFinite(n))) return null;
  const idle = parts[3] + (parts[4] || 0);
  const total = parts.reduce((acc, v) => acc + v, 0);
  return { idle, total };
}

/** /proc/meminfo：MemTotal 与 MemAvailable（kB） */
export function parseMeminfo(block: string): { totalKb: number; availableKb: number } | null {
  const total = /^MemTotal:\s+(\d+)\s+kB/m.exec(block);
  const available = /^MemAvailable:\s+(\d+)\s+kB/m.exec(block);
  if (!total || !available) return null;
  const totalKb = Number(total[1]);
  const availableKb = Number(available[1]);
  if (!Number.isFinite(totalKb) || !Number.isFinite(availableKb) || totalKb <= 0) return null;
  return { totalKb, availableKb };
}

/** df -kP /：POSIX 格式，取挂载点为 / 的行的总块与已用块 */
export function parseDfRoot(block: string): { totalKb: number; usedKb: number } | null {
  for (const line of block.trim().split('\n').reverse()) {
    const cols = line.trim().split(/\s+/);
    if (cols.length >= 6 && cols[5] === '/') {
      const totalKb = Number(cols[1]);
      const usedKb = Number(cols[2]);
      if (Number.isFinite(totalKb) && totalKb > 0 && Number.isFinite(usedKb)) {
        return { totalKb, usedKb };
      }
    }
  }
  return null;
}

/** /proc/diskstats：物理盘扇区读写累计（过滤 loop/ram 等虚拟设备） */
export function parseDiskStatsTotals(block: string): { readBytes: number; writeBytes: number } | null {
  let readBytes = 0;
  let writeBytes = 0;
  let matched = false;
  for (const line of block.split('\n')) {
    const fields = line.trim().split(/\s+/);
    if (fields.length < 10) continue;
    const devName = fields[2];
    if (/^(sd[a-z]|sd[a-z]+[0-9]|vd[a-z]|nvme\d+n\d+|xvd[a-z])([0-9]*|p[0-9]+)?$/.test(devName ?? '')) {
      matched = true;
      readBytes += (Number(fields[5]) || 0) * 512;
      writeBytes += (Number(fields[9]) || 0) * 512;
    }
  }
  return matched ? { readBytes, writeBytes } : null;
}

/** nvidia-smi 输出：单个 0-100 数字；不可用返回 null */
export function parseGpuUtilization(block: string): number | null {
  const text = block.trim();
  if (!text || text === 'N/A' || text === 'MISSING') return null;
  const value = Number(text.split('\n')[0].trim());
  if (!Number.isFinite(value) || value < 0 || value > 100) return null;
  return value;
}

const round1 = (n: number): number => Math.round(n * 10) / 10;

export class RemoteHostConnection {
  private client: Ssh2Client | null = null;
  private sampleTimer: ReturnType<typeof setInterval> | null = null;
  private sampling = false;
  private wasReady = false;
  private destroyed = false;
  private prevCpu: { idle: number; total: number; at: number } | null = null;
  private prevDisk: { readBytes: number; writeBytes: number; at: number } | null = null;
  latestMetrics: SshServerMetrics | null = null;

  /** 指纹校验失败时的结构化信息（hostVerifier 无法携带 reason，走此侧信道） */
  private fingerprintMismatch: { stored: string; received: string } | null = null;

  constructor(
    private readonly auth: RemoteHostAuthInput,
    private readonly events: RemoteHostEvents,
    private readonly knownHosts?: KnownHostsStore,
  ) {}

  /** 真实 SSH 握手；resolve = ready，reject = 认证/网络失败（含 readyTimeout） */
  connect(timeoutMs = 8000): Promise<void> {
    return new Promise<void>((resolve, reject) => {
      if (this.destroyed) {
        reject(new Error('连接已被销毁'));
        return;
      }
      const client = new Client();
      this.client = client;
      let settled = false;
      const settle = (fn: () => void) => {
        if (settled) return;
        settled = true;
        fn();
      };

      client.on('ready', () => {
        this.wasReady = true;
        settle(() => resolve());
      });
      client.on('error', (err: Error) => {
        const message = err?.message || 'SSH 连接失败';
        settle(() => {
          const wrapped = new Error(this.fingerprintMismatch ? this.buildMismatchMessage() : message);
          if (this.fingerprintMismatch) {
            (wrapped as Error & { fingerprintMismatch: { stored: string; received: string } }).fingerprintMismatch =
              this.fingerprintMismatch;
          }
          reject(wrapped);
        });
        if (this.wasReady) this.handleDisconnect(message);
      });
      client.on('close', () => {
        if (this.wasReady) this.handleDisconnect('SSH 连接已断开');
      });
      client.on('end', () => {
        if (this.wasReady) this.handleDisconnect('SSH 连接已关闭');
      });

      this.fingerprintMismatch = null;
      const config: ConnectConfig = {
        host: this.auth.host,
        port: this.auth.port ?? 22,
        username: this.auth.username,
        readyTimeout: timeoutMs,
        keepaliveInterval: 15000,
        keepaliveCountMax: 4,
      };
      if (this.knownHosts) {
        // TOFU 主机指纹校验：不设 hostHash → hostVerifier 收到原始 host key
        // Buffer（同步形态）。mismatch 时记录结构化详情并拒绝握手。
        config.hostVerifier = (hostKey: Buffer): boolean => {
          const fingerprint = fingerprintFromHostKey(hostKey);
          const check = this.knownHosts!.check(knownHostKey(this.auth.host, this.auth.port), fingerprint);
          if (check.status === 'mismatch') {
            this.fingerprintMismatch = { stored: check.stored, received: check.received };
            return false;
          }
          return true;
        };
      }
      if (this.auth.privateKey) {
        config.privateKey = this.auth.privateKey;
        if (this.auth.passphrase) config.passphrase = this.auth.passphrase;
      } else {
        config.password = this.auth.password;
      }
      client.connect(config);
    });
  }

  private buildMismatchMessage(): string {
    const mismatch = this.fingerprintMismatch!;
    return (
      '服务器主机指纹变更：当前记录 ' + mismatch.stored +
      '，本次收到 ' + mismatch.received +
      '。可能为服务器重装或中间人攻击；确认安全后可更新指纹重连。'
    );
  }

  private handleDisconnect(message: string): void {
    if (this.destroyed) return;
    this.stopSampling();
    this.events.onDisconnected(message);
  }

  /** 启动采样循环；返回首次采样的 Promise（失败不 reject，指标可为 null） */
  startSampling(intervalMs = 2500): Promise<void> {
    const first = this.sampleOnce();
    if (!this.sampleTimer && !this.destroyed) {
      this.sampleTimer = setInterval(() => {
        if (this.sampling) return;
        void this.sampleOnce();
      }, intervalMs);
    }
    return first;
  }

  stopSampling(): void {
    if (this.sampleTimer) {
      clearInterval(this.sampleTimer);
      this.sampleTimer = null;
    }
  }

  destroy(): void {
    this.destroyed = true;
    this.stopSampling();
    try {
      this.client?.end();
    } catch {
      // 连接可能已断开
    }
    this.client = null;
  }

  private execCommand(cmd: string, timeoutMs = 5000): Promise<string> {
    return new Promise<string>((resolve, reject) => {
      const client = this.client;
      if (!client || this.destroyed) {
        reject(new Error('连接不可用'));
        return;
      }
      client.exec(cmd, (err, stream) => {
        if (err) {
          reject(err);
          return;
        }
        const chunks: Buffer[] = [];
        let done = false;
        const finish = (fn: () => void) => {
          if (done) return;
          done = true;
          clearTimeout(timer);
          fn();
        };
        const timer = setTimeout(() => {
          finish(() => {
            try { stream.close(); } catch { /* already closed */ }
            reject(new Error('远端命令执行超时'));
          });
        }, timeoutMs);
        stream.on('data', (d: Buffer) => chunks.push(d));
        stream.on('close', () => finish(() => resolve(Buffer.concat(chunks).toString('utf8'))));
      });
    });
  }

  private async sampleOnce(): Promise<void> {
    if (this.destroyed || !this.client) return;
    this.sampling = true;
    try {
      const startedAt = Date.now();
      const output = await this.execCommand(SSH_SAMPLE_COMMAND);
      const sections = splitSections(output);
      const cpu = parseProcStatSample(sections.STAT ?? '');
      const mem = parseMeminfo(sections.MEM ?? '');
      const df = parseDfRoot(sections.DF ?? '');
      const disk = parseDiskStatsTotals(sections.DSK ?? '');
      const gpu = parseGpuUtilization(sections.GPU ?? '');

      // CPU / 磁盘 IO 跨采样周期差分；首个周期无法差分 → null（UI 显示「—」）
      let cpuUsagePercent: number | null = null;
      if (cpu && this.prevCpu) {
        const totalDelta = cpu.total - this.prevCpu.total;
        const idleDelta = cpu.idle - this.prevCpu.idle;
        if (totalDelta > 0 && idleDelta >= 0) {
          cpuUsagePercent = Math.max(0, Math.min(100, ((totalDelta - idleDelta) / totalDelta) * 100));
        }
      }
      if (cpu) this.prevCpu = { ...cpu, at: startedAt };

      let diskReadSpeedMbps: number | null = null;
      let diskWriteSpeedMbps: number | null = null;
      if (disk && this.prevDisk) {
        const dtSec = (startedAt - this.prevDisk.at) / 1000;
        if (dtSec >= 0.5) {
          diskReadSpeedMbps = Math.max(0, (disk.readBytes - this.prevDisk.readBytes) / dtSec / (1024 * 1024));
          diskWriteSpeedMbps = Math.max(0, (disk.writeBytes - this.prevDisk.writeBytes) / dtSec / (1024 * 1024));
        }
      }
      if (disk) this.prevDisk = { ...disk, at: startedAt };

      const metrics: SshServerMetrics = {
        cpuUsagePercent: cpuUsagePercent === null ? null : round1(cpuUsagePercent),
        gpuUsagePercent: gpu === null ? null : round1(gpu),
        memoryUsagePercent: mem ? round1(((mem.totalKb - mem.availableKb) / mem.totalKb) * 100) : null,
        memoryUsedGb: mem ? round1((mem.totalKb - mem.availableKb) / 1024 / 1024) : null,
        memoryTotalGb: mem ? round1(mem.totalKb / 1024 / 1024) : null,
        diskUsagePercent: df ? round1((df.usedKb / df.totalKb) * 100) : null,
        diskUsedGb: df ? round1(df.usedKb / 1024 / 1024) : null,
        diskTotalGb: df ? round1(df.totalKb / 1024 / 1024) : null,
        diskReadSpeedMbps: diskReadSpeedMbps === null ? null : round1(diskReadSpeedMbps),
        diskWriteSpeedMbps: diskWriteSpeedMbps === null ? null : round1(diskWriteSpeedMbps),
        updatedAt: Date.now(),
      };
      this.latestMetrics = metrics;
      this.events.onMetrics(metrics);
    } catch {
      // 单次采样失败保留旧值；连接级故障由 close/error 事件处理
    } finally {
      this.sampling = false;
    }
  }
}
