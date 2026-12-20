import fs from 'node:fs';
import path from 'node:path';
import type { UpstreamSyncContext } from './context.ts';

export function applyInspectorSnapshot(ctx: UpstreamSyncContext): void {
  const { nmScopeDir } = ctx;

  // =========================================================================
  // 8. 0.2.2-rc.1 / master Update 5: Cordis Inspector Snapshot Budget (#7425)
  // =========================================================================
  const inspectorIndex = path.join(nmScopeDir, 'dsh-experimental-inspector/lib/index.js');
  if (fs.existsSync(inspectorIndex)) {
    let code = fs.readFileSync(inspectorIndex, 'utf8');
    let modified = false;
    if (!code.includes('const SOURCE_FRAME_OVERHEAD_BYTES = 4096;')) {
      code = code.replace(
        'const MAX_TOPIC_CODE_UNITS = 128;',
        'const SOURCE_FRAME_OVERHEAD_BYTES = 4096;\nconst MAX_TOPIC_CODE_UNITS = 128;',
      );
      modified = true;
    }
    if (!code.includes('maxStatePayloadBytes')) {
      const budgetHelpers = `const MAX_TOPIC_CODE_UNITS = 128;
const STATE_RECORD_OVERHEAD_BYTES = 1024;
function maxStatePayloadBytes(maxFrameBytes) {
\treturn maxFrameBytes - SOURCE_FRAME_OVERHEAD_BYTES - STATE_RECORD_OVERHEAD_BYTES;
}
`;
      code = code.replace(
        'function resolveInspectorOptions(options = {}) {',
        budgetHelpers + 'function resolveInspectorOptions(options = {}) {',
      );
      code = code.replace(
        'if (Math.ceil(spec.maxBodyChunkBytes / 3) * 4 + 4096 > spec.maxSourceFrameBytes) throw new Error("inspector: maxSourceFrameBytes cannot carry one base64 body chunk");',
        'if (Math.ceil(spec.maxBodyChunkBytes / 3) * 4 + 4096 > spec.maxSourceFrameBytes) throw new Error("inspector: maxSourceFrameBytes cannot carry one base64 body chunk");\n\tif (maxStatePayloadBytes(spec.maxSourceFrameBytes) <= 0) throw new Error("inspector: maxSourceFrameBytes cannot carry a Cordis tree snapshot");',
      );
      code = code.replace(
        'maxBytes: spec.maxSourceFrameBytes - 4096',
        'maxBytes: maxStatePayloadBytes(spec.maxSourceFrameBytes)',
      );
      modified = true;
    }
    if (code.includes('export { Config, apply, inject, name, resolveInspectorOptions, startInspector };')) {
      code = code.replace(
        'export { Config, apply, inject, name, resolveInspectorOptions, startInspector };',
        'export { Config, MAX_TOPIC_CODE_UNITS, STATE_RECORD_OVERHEAD_BYTES, apply, inject, maxStatePayloadBytes, name, resolveInspectorOptions, startInspector };',
      );
      modified = true;
    }
    if (modified) {
      fs.writeFileSync(inspectorIndex, code, 'utf8');
    }
  }

  const inspectorClient = path.join(nmScopeDir, 'dsh-experimental-inspector/lib/client.js');
  if (fs.existsSync(inspectorClient)) {
    let code = fs.readFileSync(inspectorClient, 'utf8');
    let modified = false;
    if (!code.includes('const SOURCE_FRAME_OVERHEAD_BYTES = 4096;') && code.includes('const STATE_RECORD_OVERHEAD_BYTES = 1024;')) {
      code = code.replace(
        'const STATE_RECORD_OVERHEAD_BYTES = 1024;',
        'const SOURCE_FRAME_OVERHEAD_BYTES = 4096;\n\t\tconst STATE_RECORD_OVERHEAD_BYTES = 1024;',
      );
      modified = true;
    }
    if (!code.includes('maxStatePayloadBytes')) {
      code = code.replace(
        'const INSPECTOR_BOOTSTRAP_ROUTE = "/api/experimental-inspector/bootstrap".slice(1);',
        'const INSPECTOR_BOOTSTRAP_ROUTE = "/api/experimental-inspector/bootstrap".slice(1);\n\t\tconst STATE_RECORD_OVERHEAD_BYTES = 1024;\n\t\tfunction maxStatePayloadBytes(maxFrameBytes) {\n\t\t\treturn maxFrameBytes - SOURCE_FRAME_OVERHEAD_BYTES - STATE_RECORD_OVERHEAD_BYTES;\n\t\t}',
      );
      code = code.replace(
        'maxBytes: bootstrap.maxFrameBytes - 4096',
        'maxBytes: maxStatePayloadBytes(bootstrap.maxFrameBytes)',
      );
      modified = true;
    }
    if (modified) {
      fs.writeFileSync(inspectorClient, code, 'utf8');
    }
  }
}
