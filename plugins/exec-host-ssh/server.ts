// SSH 执行主机插件（服务端）：提供 /api/dsh-exec-host/ssh-hosts 读写 ~/.ssh/config。
import { handleExecHostSshConfigApiRequest } from './lib/exec-host-ssh-config-api.ts';
import type { LocalServerPluginInstance } from '../../src/utils/local-plugins.ts';

export default function createExecHostSshPlugin(): LocalServerPluginInstance {
  return {
    handleRequest: (req, res) => handleExecHostSshConfigApiRequest(req, res),
  };
}
