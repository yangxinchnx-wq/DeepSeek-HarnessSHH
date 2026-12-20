// MCP Desktop 插件（服务端）：/api/mcp-settings 等接口与本地 MCP 桌面配置存储。
import path from 'node:path';
import { McpDesktopStore, handleMcpDesktopApiRequest } from './lib/mcp-desktop-store.ts';
import type { LocalServerPluginContext, LocalServerPluginInstance } from '../../src/utils/local-plugins.ts';

export default function createMcpDesktopPlugin(ctx: LocalServerPluginContext): LocalServerPluginInstance {
  const stateDir = path.join(ctx.workspaceRoot, 'deepseek-harness', 'superagent-state');
  const store = new McpDesktopStore(stateDir, ctx.defaultWorkspaceDir);
  return {
    services: { mcpDesktopStore: store },
    handleRequest: (req, res) => handleMcpDesktopApiRequest(req, res, store),
  };
}
