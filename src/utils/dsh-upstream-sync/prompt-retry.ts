import fs from 'node:fs';
import path from 'node:path';
import type { UpstreamSyncContext } from './context.ts';

export function applyPromptRetry(ctx: UpstreamSyncContext): void {
  const { nmScopeDir } = ctx;

  // =========================================================================
  // 4. 0.2.2-rc.1 / master Update 1: Web Prompt Retry Deduplication (#7853)
  // =========================================================================
  const sessionControllerIndex = path.join(nmScopeDir, 'dsh-api-session-controller/lib/index.js');
  if (fs.existsSync(sessionControllerIndex)) {
    let code = fs.readFileSync(sessionControllerIndex, 'utf8');
    if (!code.includes('promptReceipts = /* @__PURE__ */ new WeakMap();')) {
      code = code.replace(
        'var SessionCommandController = class {\n\tctx;\n\tagents;\n\tdefaultCwd;',
        'var SessionCommandController = class {\n\tctx;\n\tagents;\n\tdefaultCwd;\n\tpromptReceipts = /* @__PURE__ */ new WeakMap();',
      );
      code = code.replace(
        'if (hasPromptRequest(agent, request.requestId)) return { accepted: true };',
        'if (this.hasPromptRequest(agent.session, request.requestId)) return { accepted: true };',
      );
      code = code.replace(
        'const admission = resolvePromptFileReceipts(request.content, (receiptId) => this.ctx.fileUploads.resolve(agent, receiptId));\n\t\tconst hasImage = admission.content.some((part) => part.type === "image");\n\t\tconst admit = async () => {',
        'const hasImage = request.content.some((part) => part.type === "image" || part.type === "file" && this.ctx.fileUploads.resolve(agent, part.receiptId)?.type === "image");\n\t\tconst admit = async () => {\n\t\t\tif (this.hasPromptRequest(agent.session, request.requestId)) return { accepted: true };\n\t\t\tconst admission = resolvePromptFileReceipts(request.content, (receiptId) => this.ctx.fileUploads.resolve(agent, receiptId));',
      );
      const hasPromptMethod = `\thasPromptRequest(session, requestId) {
\t\tlet receipts = this.promptReceipts.get(session);
\t\tif (receipts === void 0) {
\t\t\treceipts = {
\t\t\t\toffset: SessionLogOffset(0),
\t\t\t\tmessages: /* @__PURE__ */ new Set(),
\t\t\t\trequests: /* @__PURE__ */ new Set()
\t\t\t};
\t\t\tthis.promptReceipts.set(session, receipts);
\t\t}
\t\tif (receipts.requests.has(requestId)) return true;
\t\tconst events = session.snapshotEvents(receipts.offset);
\t\treceipts.offset = SessionLogOffset(receipts.offset + events.length);
\t\tfor (const event of events) {
\t\t\tif (event.seq < session.inheritedEventCount) continue;
\t\t\tconst messages = event.type === "agent/inbox/spliced" ? event.data.inserted : event.type === "user/message" ? [event.data] : [];
\t\t\tfor (const message of messages) {
\t\t\t\tif (receipts.messages.has(message.id)) continue;
\t\t\t\treceipts.messages.add(message.id);
\t\t\t\tconst source = message.source;
\t\t\t\tif ((source.kind === "user" || source.kind === "retry") && "rpcId" in source) receipts.requests.add(source.rpcId);
\t\t\t}
\t\t}
\t\treturn receipts.requests.has(requestId);
\t}
\tasync forkWorkspace(source) {`;
      code = code.replace('\tasync forkWorkspace(source) {', hasPromptMethod);
      fs.writeFileSync(sessionControllerIndex, code, 'utf8');
    }
  }
}
