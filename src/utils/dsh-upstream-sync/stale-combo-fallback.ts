import fs from 'node:fs';
import path from 'node:path';
import type { UpstreamSyncContext } from './context.ts';

export function applyStaleComboFallback(ctx: UpstreamSyncContext): void {
  const { nmScopeDir } = ctx;

  // =========================================================================
  // 11. Stale Combo Revision Fallback in dsh-client-modules
  // =========================================================================
  const clientModulesIndex = path.join(nmScopeDir, 'dsh-client-modules/lib/index.js');
  if (fs.existsSync(clientModulesIndex)) {
    let code = fs.readFileSync(clientModulesIndex, 'utf8');
    // Upgrade earlier pathname check if present
    if (code.includes('requestUrl.pathname === PLUGIN_ROUTE && requestUrl.search.startsWith("??")')) {
      code = code.replace(
        'requestUrl.pathname === PLUGIN_ROUTE && requestUrl.search.startsWith("??")',
        '(requestUrl.pathname === PLUGIN_ROUTE || requestUrl.pathname === "/plugins/") && requestUrl.search.startsWith("??")',
      );
      fs.writeFileSync(clientModulesIndex, code, 'utf8');
    } else if (!code.includes('fallbackCombo = buildCombo')) {
      code = code.replace(
        'const response = this.responses.get(resourceUrl) ?? this.previousBatchResponses.get(resourceUrl) ?? this.chunkResponse(requestUrl);',
        `let response = this.responses.get(resourceUrl) ?? this.previousBatchResponses.get(resourceUrl) ?? this.chunkResponse(requestUrl);
\t\tif (response === void 0 && (requestUrl.pathname === PLUGIN_ROUTE || requestUrl.pathname === "/plugins/") && requestUrl.search.startsWith("??")) {
\t\t\tconst rawQuery = requestUrl.search.slice(2).replace(/&rev=[^&]*$/, "");
\t\t\tconst isMap = rawQuery.endsWith(".map");
\t\t\tconst ids = rawQuery.split(",").map((part) => part.replace(/\\/client\\.js(?:\\.map)?$/, "")).filter(Boolean);
\t\t\tconst records = ids.map((id) => this.table.get(id)).filter((r) => r !== void 0);
\t\t\tif (records.length > 0) {
\t\t\t\tconst fallbackCombo = buildCombo(records, this.readSourceMap);
\t\t\t\tresponse = {
\t\t\t\t\tbody: isMap ? fallbackCombo.sourceMapBody : fallbackCombo.scriptBody,
\t\t\t\t\tcontentType: isMap ? "application/json; charset=utf-8" : "text/javascript; charset=utf-8"
\t\t\t\t};
\t\t\t}
\t\t}`,
      );
      fs.writeFileSync(clientModulesIndex, code, 'utf8');
    }
  }
}
