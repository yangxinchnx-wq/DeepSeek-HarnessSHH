import fs from 'node:fs';
import path from 'node:path';
import type { UpstreamSyncContext } from './context.ts';

export function applySessionStatsPills(ctx: UpstreamSyncContext): void {
  const { nmScopeDir } = ctx;

  // =========================================================================
  // 1b. Session-stats pills: always show the full reading on hover.
  // Upstream gates the pill tooltip behind onlyWhenClipped (ellipsis), which
  // hides the hover reading entirely when the label fits — restore it.
  // Handles both the formatted (rc.1) and minified (rc.3+) bundle shapes.
  // =========================================================================
  const chatClientPath = path.join(nmScopeDir, 'dsh-client-ui-chat/lib/client.js');
  if (fs.existsSync(chatClientPath)) {
    let code = fs.readFileSync(chatClientPath, 'utf8');
    if (code.includes('onlyWhenClipped: true')) {
      code = code.replace('onlyWhenClipped: true', 'onlyWhenClipped: false');
      fs.writeFileSync(chatClientPath, code, 'utf8');
    } else if (code.includes('onlyWhenClipped:true') && !code.includes('onlyWhenClipped:false')) {
      code = code.replace('onlyWhenClipped:true', 'onlyWhenClipped:false');
      fs.writeFileSync(chatClientPath, code, 'utf8');
    }
  }
}
