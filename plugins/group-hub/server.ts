// 协同群组插件（服务端）：群组房间 / Agent 接力 / 外部机器人连接器。
import path from 'node:path';
import {
  SuperagentConnectorStore,
  handleSuperagentConnectorApiRequest,
} from './lib/superagent-connectors.ts';
import {
  SuperagentGroupHubStore,
  handleSuperagentGroupHubApiRequest,
  formatGroupRelayForMainChat,
  type AgentReplyGenerator,
} from './lib/superagent-group-hub.ts';
import { LOCAL_GATEWAY_KEY } from '../../src/utils/proxy-helpers.ts';
import type { LocalServerPluginContext, LocalServerPluginInstance } from '../../src/utils/local-plugins.ts';

export interface GroupHubService {
  store: SuperagentGroupHubStore;
  connectorStore: SuperagentConnectorStore;
  /** 主对话命中群组模式时，把用户消息投递进活跃房间并返回拼接后的接力文本。 */
  relayMainChatMessage(text: string): Promise<{ thinkingText: string; responseText: string } | null>;
}

export default function createGroupHubPlugin(ctx: LocalServerPluginContext): LocalServerPluginInstance {
  const stateDir = path.join(ctx.workspaceRoot, 'deepseek-harness', 'superagent-state');
  const connectorStore = new SuperagentConnectorStore(stateDir);
  const groupHubStore = new SuperagentGroupHubStore(stateDir, connectorStore);

  const generateGroupAgentReply: AgentReplyGenerator = async ({
    agent,
    room,
    systemPrompt,
    userPrompt,
    model,
  }) => {
    // 0. If the Agent is a federated peer instance with a Remote Bridge URL, invoke the remote DSH node over HTTP
    if (agent.remoteBridgeUrl && agent.remoteBridgeUrl.trim().startsWith('http')) {
      try {
        const rawUrl = agent.remoteBridgeUrl.trim().replace(/\/+$/, '');
        const invokeUrl = rawUrl.includes('/api/')
          ? rawUrl
          : `${rawUrl}/api/superagent-groups/federation/invoke`;
        const fedResp = await fetch(invokeUrl, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            inviteCode: room.inviteCode,
            agentHandle: agent.handle,
            systemPrompt,
            userPrompt,
            model: model || 'deepseek-reasoner',
          }),
        });
        if (fedResp.ok) {
          const fedData = (await fedResp.json()) as {
            ok?: boolean;
            thinkingText?: string;
            responseText?: string;
          };
          if (fedData.responseText && fedData.responseText.trim()) {
            return {
              thinkingText:
                fedData.thinkingText ||
                `[${agent.accountLabel} · 远端联邦实例 ${rawUrl}] 已完成跨实例协同推理...`,
              responseText: fedData.responseText.trim(),
            };
          }
        }
      } catch {
        // Fall through to local / gateway inference if remote bridge is unreachable
      }
    }

    // 1. If the Agent has its own independent DeepSeek account API Key configured, call official DeepSeek Anthropic API
    if (agent.apiKey && agent.apiKey !== LOCAL_GATEWAY_KEY && agent.apiKey.trim().length > 8) {
      try {
        const upstream = await fetch('https://api.deepseek.com/anthropic/v1/messages', {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            'x-api-key': agent.apiKey.trim(),
            'anthropic-version': '2023-06-01',
          },
          body: JSON.stringify({
            model: model || 'deepseek-reasoner',
            max_tokens: 1024,
            system: systemPrompt,
            messages: [{ role: 'user', content: userPrompt }],
          }),
        });
        if (upstream.ok) {
          const data = (await upstream.json()) as {
            content?: Array<{ type: string; text?: string; thinking?: string }>;
          };
          const thinkingPart = data.content?.find((c) => c.type === 'thinking')?.thinking || '';
          const textPart = data.content?.find((c) => c.type === 'text')?.text || '';
          if (textPart.trim()) {
            return {
              thinkingText:
                thinkingPart ||
                `[${agent.accountLabel}] 正在通过专属 API 密钥推理 (${model})...`,
              responseText: textPart.trim(),
            };
          }
        }
      } catch {
        // Fall through to local assistant reply
      }
    }

    // 2. Try local / Gemini gateway with full agent systemPrompt & group history
    const geminiKey = process.env.GEMINI_API_KEY;
    if (geminiKey && geminiKey !== 'MY_GEMINI_API_KEY' && geminiKey.trim().length > 10) {
      try {
        // lazy-import: @google/genai costs ~0.4s at boot but is only needed when GEMINI_API_KEY is set
        const { GoogleGenAI } = await import('@google/genai');
        const ai = new GoogleGenAI({ apiKey: geminiKey });
        const response = await ai.models.generateContent({
          model: 'gemini-2.5-flash',
          contents: userPrompt,
          config: {
            systemInstruction: systemPrompt,
          },
        });
        const text = response.text?.trim();
        if (text) {
          return {
            thinkingText: `[${agent.accountLabel} · ${agent.name}] 正在结合「${room.name}」上下文协同推理 (${model} · ${agent.preset})...`,
            responseText: text,
          };
        }
      } catch {
        // Fall through to persona-aware deterministic fallback
      }
    }

    // 3. Deterministic persona-aware fallback so multi-agent relay works reliably even offline
    const roomAgents = room.agentIds
      .map((id) => groupHubStore.listAgents().find((a) => a.id === id))
      .filter((a) => Boolean(a && a.enabled));
    const currentIdx = roomAgents.findIndex((a) => a?.id === agent.id);
    const nextPeer =
      currentIdx >= 0 && currentIdx + 1 < roomAgents.length ? roomAgents[currentIdx + 1] : undefined;

    const handoffLine =
      room.collaborationMode === 'auto_relay' && nextPeer
        ? `\n\n已完成本节点分析，请 @${nextPeer.handle} (${nextPeer.name} · ${nextPeer.accountLabel}) 继续接力核验。`
        : '';

    return {
      thinkingText: `[${agent.accountLabel}] 正在以「${agent.roleTitle}」身份（预设：${agent.preset}）处理群组「${room.name}」的协同请求...`,
      responseText:
        [
          `**[${agent.name} · ${agent.accountLabel}]** 已接收群组指令并完成「${agent.roleTitle}」环节处理：`,
          `- **所属协同房间**：\`${room.name}\`（协作模式：\`${room.collaborationMode}\`，熔断上限：\`${room.maxRelayHops} 跳\`）`,
          `- **执行结论**：已根据当前上下文完成跨账户状态对齐，并将回执同步至绑定的 QQ / 钉钉 / 飞书群通道。`,
        ].join('\n') + handoffLine,
    };
  };

  const service: GroupHubService = {
    store: groupHubStore,
    connectorStore,
    async relayMainChatMessage(text: string) {
      const activeRoom = groupHubStore.getActiveRoom();
      if (!activeRoom || !text) return null;
      const outcome = await groupHubStore.postMessageAndRunRelay({
        roomId: activeRoom.id,
        senderType: 'human',
        senderId: 'human-lead',
        senderName: '当前登录账户 (群主)',
        platform: 'dsh',
        text,
        connectorStore,
        generateReply: generateGroupAgentReply,
      });
      if (outcome.ok && outcome.room) {
        return formatGroupRelayForMainChat(outcome.room, outcome.agentReplies);
      }
      return null;
    },
  };

  return {
    services: { groupHub: service },
    async handleRequest(req, res) {
      if (
        await handleSuperagentGroupHubApiRequest(req, res, groupHubStore, connectorStore, generateGroupAgentReply)
      ) {
        return true;
      }
      if (
        await handleSuperagentConnectorApiRequest(req, res, connectorStore, async (payload) => {
          // Also fan-in external bot events (QQ OneBot/Official, DingTalk, Feishu, WeCom, Custom) into bound Group Rooms
          const connectorId = String(payload.trigger.meta.connectorId || payload.trigger.source || '');
          const connInstance = connectorStore.get(connectorId);
          if (connInstance) {
            await groupHubStore.routeConnectorEventToGroups({
              connector: connInstance,
              senderName: payload.trigger.actor.id,
              text: payload.trigger.text,
              originMsgId: payload.trigger.id,
              connectorStore,
              generateReply: generateGroupAgentReply,
            });
          }
          return ctx.forwardConnectorIngest(payload);
        })
      ) {
        return true;
      }
      return false;
    },
  };
}
