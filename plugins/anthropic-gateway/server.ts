// 本地 Anthropic 网关插件（:3082）：无真实 API Key 时兜底 /v1/messages，
// 命中群组模式时先走 group-hub 服务做多 Agent 接力，否则用本地/Gemini 回复。
import http from 'node:http';
import {
  LOCAL_GATEWAY_KEY,
  extractPromptFromAnthropicRequest,
  formatAnthropicSseEvents,
} from '../../src/utils/proxy-helpers.ts';
import type { LocalServerPluginContext, LocalServerPluginInstance } from '../../src/utils/local-plugins.ts';
import type { GroupHubService } from '../group-hub/server.ts';

const GATEWAY_PORT = 3082;

async function generateLocalAssistantReply(
  defaultWorkspaceDir: string,
  systemPrompt: string,
  userPrompt: string,
  model: string,
  isTitleRequest = false,
): Promise<{ thinkingText: string; responseText: string }> {
  const cleanUserPrompt = userPrompt.replace(/^user:\s*/i, '').trim();

  if (isTitleRequest) {
    return {
      thinkingText: '',
      responseText: 'Cordis Plugin Architecture',
    };
  }

  const geminiKey = process.env.GEMINI_API_KEY;

  if (geminiKey && geminiKey !== 'MY_GEMINI_API_KEY' && geminiKey.trim().length > 10) {
    try {
      // lazy-import: @google/genai costs ~0.4s at boot but is only needed when GEMINI_API_KEY is set
      const { GoogleGenAI } = await import('@google/genai');
      const ai = new GoogleGenAI({ apiKey: geminiKey });
      const response = await ai.models.generateContent({
        model: 'gemini-2.5-flash',
        contents: cleanUserPrompt || 'Hello',
        config: {
          systemInstruction:
            systemPrompt?.trim() ||
            'You are DeepSeek Harness, an open-source coding agent built on the Cordis "Everything is a Plugin" architecture. Answer clearly and concisely in Markdown.',
        },
      });
      const text = response.text?.trim();
      if (text) {
        return {
          thinkingText: `Analyzing workspace context (${defaultWorkspaceDir}) with ${model}...`,
          responseText: text,
        };
      }
    } catch {
      // Fall through to deterministic local response if Gemini call fails
    }
  }

  return {
    thinkingText: `Inspecting workspace files in ${defaultWorkspaceDir} and coordinating Cordis plugins (${model})...`,
    responseText: [
      '### DeepSeek Harness — Cordis Plugin Architecture',
      '',
      '**DeepSeek Harness (`@deepseek-ai/dsh`)** is built on the **"Everything is a Plugin"** design philosophy powered by [Cordis](https://github.com/cordiverse/cordis):',
      '',
      '1. **Host & Web Client Split**: The Node.js host orchestrates sessions, file sandboxes, terminals, and LLM providers while synchronizing state over multiplexed RPC (`/api/remote.mux`) to the reactive frontend.',
      '2. **Composable Agent Loop**: Tool dispatch, subagent delegation, context compaction, and permission policies (`Workspace Write` / `Read Only` / `Full Access`) operate as modular Cordis services.',
      `3. **Active Workspace**: \`${defaultWorkspaceDir}\` (containing \`AGENTS.md\`, \`README.md\`, \`package.json\`, and \`docs/\`).`,
    ].join('\n'),
  };
}

function startAnthropicGateway(
  defaultWorkspaceDir: string,
  getGroupHub: () => GroupHubService | undefined,
): Promise<http.Server> {
  return new Promise((resolve) => {
    const gateway = http.createServer(async (req, res) => {
      if (
        req.method === 'POST' &&
        (req.url?.startsWith('/v1/messages') || req.url?.startsWith('/anthropic/v1/messages'))
      ) {
        const chunks: Buffer[] = [];
        req.on('data', (chunk: Buffer) => chunks.push(chunk));
        req.on('end', async () => {
          const rawBody = Buffer.concat(chunks).toString('utf8');
          const apiKeyHeader = String(req.headers['x-api-key'] || '').trim();

          // If the user configured their own real DeepSeek API key in Settings -> Models,
          // proxy directly to the official DeepSeek Anthropic endpoint.
          if (apiKeyHeader && apiKeyHeader !== LOCAL_GATEWAY_KEY) {
            try {
              const upstream = await fetch('https://api.deepseek.com/anthropic/v1/messages', {
                method: 'POST',
                headers: {
                  'content-type': 'application/json',
                  'x-api-key': apiKeyHeader,
                  'anthropic-version': String(req.headers['anthropic-version'] || '2023-06-01'),
                },
                body: rawBody,
              });

              res.writeHead(upstream.status, {
                'content-type': upstream.headers.get('content-type') || 'text/event-stream',
                'cache-control': 'no-cache',
                connection: 'keep-alive',
              });

              if (upstream.body) {
                const reader = upstream.body.getReader();
                while (true) {
                  const { done, value } = await reader.read();
                  if (done) break;
                  res.write(Buffer.from(value));
                }
              }
              res.end();
              return;
            } catch (err) {
              res.writeHead(502, { 'content-type': 'application/json' });
              res.end(
                JSON.stringify({
                  type: 'error',
                  error: {
                    type: 'api_error',
                    message: err instanceof Error ? err.message : 'Upstream connection error',
                  },
                }),
              );
              return;
            }
          }

          let parsedBody: unknown = {};
          try {
            parsedBody = JSON.parse(rawBody);
          } catch {
            parsedBody = {};
          }

          const { model, systemPrompt, userPrompt, stream, isTitleRequest } =
            extractPromptFromAnthropicRequest(parsedBody);

          const cleanText = userPrompt.replace(/^user:\s*/i, '').trim();

          let thinkingText = '';
          let responseText = '';

          if (!isTitleRequest && cleanText) {
            const groupHub = getGroupHub();
            if (groupHub) {
              try {
                const relayed = await groupHub.relayMainChatMessage(cleanText);
                if (relayed) {
                  thinkingText = relayed.thinkingText;
                  responseText = relayed.responseText;
                }
              } catch {
                // 群组接力失败时回落到本地回复
              }
            }
          }

          if (!responseText) {
            const localReply = await generateLocalAssistantReply(
              defaultWorkspaceDir,
              systemPrompt,
              userPrompt,
              model,
              isTitleRequest,
            );
            thinkingText = localReply.thinkingText;
            responseText = localReply.responseText;
          }

          const messageId = `msg_${Date.now()}`;

          if (!stream) {
            res.writeHead(200, { 'content-type': 'application/json' });
            res.end(
              JSON.stringify({
                id: messageId,
                type: 'message',
                role: 'assistant',
                model,
                content: [
                  { type: 'thinking', thinking: thinkingText },
                  { type: 'text', text: responseText },
                ],
                stop_reason: 'end_turn',
                stop_sequence: null,
                usage: { input_tokens: 64, output_tokens: 128 },
              }),
            );
            return;
          }

          res.writeHead(200, {
            'content-type': 'text/event-stream; charset=utf-8',
            'cache-control': 'no-cache',
            connection: 'keep-alive',
          });

          const frames = formatAnthropicSseEvents({
            messageId,
            model,
            thinkingText,
            responseText,
          });

          for (const frame of frames) {
            res.write(frame);
          }
          res.end();
        });
        return;
      }

      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ status: 'ok', service: 'dsh-anthropic-gateway' }));
    });

    gateway.listen(GATEWAY_PORT, '127.0.0.1', () => {
      resolve(gateway);
    });
  });
}

export default function createAnthropicGatewayPlugin(ctx: LocalServerPluginContext): LocalServerPluginInstance {
  return {
    async start() {
      // 延迟到 start 阶段再解析 group-hub 服务：此时所有插件的 services 都已注册。
      await startAnthropicGateway(ctx.defaultWorkspaceDir, () => ctx.getService<GroupHubService>('groupHub'));
    },
  };
}
