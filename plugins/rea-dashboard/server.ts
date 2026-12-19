// REA 仪表盘插件（服务端）：注册 REA stdio MCP、/api/rea-dashboard/* 端点，
// 并在 boot sync 时给 rea-agents 打 Windows/Kuna 平台门补丁。
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import {
  handleReaDashboardApiRequest,
  readMountedFamilies,
  REA_DEFAULT_FAMILIES,
} from './lib/rea-dashboard-api.ts';
import { applyReaKunaWindowsPatch } from './lib/rea-kuna-win32-patch.ts';
import type { LocalServerPluginContext, LocalServerPluginInstance } from '../../src/utils/local-plugins.ts';
import type { ProfileMcpServerSpec } from '../../src/utils/proxy-helpers.ts';

/** REA's self-check gate, mirrored: 22.x>=22.23.4, 24.x>=24.22.1, 26.12.1+. */
function satisfiesReaNodeRange(version: string): boolean {
  const match = /^v?(\d+)\.(\d+)\.(\d+)/.exec(version.trim());
  if (!match) {
    return false;
  }
  const [major, minor, patch] = [Number(match[1]), Number(match[2]), Number(match[3])];
  if (major === 22) {
    return minor > 23 || (minor === 23 && patch >= 4);
  }
  if (major === 24) {
    return minor > 22 || (minor === 22 && patch >= 1);
  }
  if (major >= 26) {
    return major > 26 || minor > 12 || (minor === 12 && patch >= 1);
  }
  return false;
}

/** Pick a Node runtime REA will actually accept. The server may itself run
 *  under a bundled/managed runtime (e.g. an IDE-managed node) that fails REA's
 *  version gate, so fall back to the system install instead of registering a
 *  server that exits on startup ("Connection closed" in probe). */
function resolveReaNodeCommand(): string | null {
  if (satisfiesReaNodeRange(process.versions.node)) {
    return process.execPath;
  }
  const candidates = [
    path.join(process.env.ProgramFiles || 'C:\\Program Files', 'nodejs', 'node.exe'),
  ];
  for (const candidate of candidates) {
    if (!fs.existsSync(candidate)) {
      continue;
    }
    try {
      const version = execFileSync(candidate, ['--version'], { timeout: 15000 }).toString();
      if (satisfiesReaNodeRange(version)) {
        return candidate;
      }
    } catch {
      // Unparsable or failed — try the next candidate.
    }
  }
  return null;
}

/**
 * Local stdio MCP server for REA, registered into the generated profile patch
 * so the agent actually sees it (the `mcp-manager` plugin fleet).
 */
function buildReaMcpServer(rootDir: string): Record<string, ProfileMcpServerSpec> {
  const servers: Record<string, ProfileMcpServerSpec> = {};
  const reaEntry = path.join(rootDir, 'node_modules', 'rea-agents', 'scripts', 'rea.mjs');
  if (!fs.existsSync(reaEntry)) {
    return servers;
  }
  const reaNode = resolveReaNodeCommand();
  if (!reaNode) {
    console.warn('[mcp] no Node runtime satisfies REA (22.x>=22.23.4, 24.x>=24.22.1, 26.12.1+) — REA not registered');
    return servers;
  }
  const env: Record<string, string> = {
    // `process.execPath` may be Electron in packaged builds; this keeps it headless.
    ELECTRON_RUN_AS_NODE: '1',
    // Mount selection from the REA dashboard (mount.json), falling back to the
    // curated default. REA advertises 285 tools (~860 KB of schema) when the
    // scope is absent, so keep an explicit selection on this machine.
    REA_MCP_TOOL_FAMILIES: (readMountedFamilies() || REA_DEFAULT_FAMILIES).join(','),
  };
  // Ghidra / JDK / jadx bridge are discovered from ~/.dsh/tools and pinned here
  // (same rationale as REA_IDA_MCP_CONFIG below): the harness server spawn chain
  // (schtasks/Electron) does not pick up freshly-set user env vars, so relying
  // on GHIDRA_INSTALL_DIR / JAVA_HOME makes doctor falsely report them missing
  // until the machine is rebooted. Directory names are globbed (ghidra_*,
  // jdk-*) so version bumps in tools/ need no code change.
  const toolsDir = path.join(os.homedir(), '.dsh', 'tools');
  try {
    const entries = fs.readdirSync(toolsDir, { withFileTypes: true });
    const jdk = entries.find((e) => e.isDirectory() && /^jdk-\d/.test(e.name));
    if (jdk) {
      env.JAVA_HOME = path.join(toolsDir, jdk.name);
    }
    const ghidra = entries.find((e) => e.isDirectory() && /^ghidra_/.test(e.name));
    if (ghidra) {
      env.GHIDRA_INSTALL_DIR = path.join(toolsDir, ghidra.name);
    }
    const jadxJar = entries.find(
      (e) => e.isFile() && /^jadx-headless-mcp-.*\.jar$/.test(e.name),
    );
    if (jadxJar) {
      env.REA_JADX_MCP_JAR = path.join(toolsDir, jadxJar.name);
    }
  } catch {
    // tools dir absent — REA still works for in-process families; doctor
    // reports ghidra/jadx as unconfigured instead of falsely healthy.
  }
  const kunaExe = path.join(os.homedir(), '.dsh', 'tools', 'kuna', 'kuna.exe');
  if (fs.existsSync(kunaExe)) {
    env.REA_KUNA_COMMAND = kunaExe;
    // The windows-x86_64 zip ships no SLEIGH specs; they come from the
    // matching `kuna-v<ver>-specs.tar.gz` release archive.
    const kunaSpecs = path.join(os.homedir(), '.dsh', 'tools', 'kuna', 'specs');
    if (fs.existsSync(kunaSpecs)) {
      env.KUNA_SPECS = kunaSpecs;
    }
  }
  // IDA (Free 9.3) MCP registration — set here rather than as a user env var so
  // the whole server.ts→electron→rea spawn chain inherits it regardless of how
  // the app was launched (schtasks doesn't pick up fresh user env vars).
  const idaMcpConfig = path.join(os.homedir(), '.dsh', 'tools', 'ida-mcp-registration.json');
  if (fs.existsSync(idaMcpConfig)) {
    env.REA_IDA_MCP_CONFIG = idaMcpConfig;
  }
  servers.rea = { command: reaNode, args: [reaEntry, 'mcp'], cwd: rootDir, env };
  return servers;
}

export default function createReaDashboardPlugin(ctx: LocalServerPluginContext): LocalServerPluginInstance {
  const reaEntry = path.join(ctx.rootDir, 'node_modules', 'rea-agents', 'scripts', 'rea.mjs');
  const getServers = (): Record<string, ProfileMcpServerSpec> => buildReaMcpServer(ctx.rootDir);
  return {
    mcpServers: getServers,
    onBootSync: () => applyReaKunaWindowsPatch(ctx.rootDir),
    handleRequest: (req, res) =>
      handleReaDashboardApiRequest(req, res, {
        getServers,
        reaEntry,
        writePatch: ctx.rewriteProfilePatch,
        restartWeb: ctx.restartDshWeb,
        isRestarting: ctx.isRestarting,
      }),
  };
}
