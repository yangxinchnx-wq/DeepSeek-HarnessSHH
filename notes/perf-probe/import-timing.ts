// Read-only probe: mirrors server.ts static imports, timed individually under tsx.
const T0 = performance.now();
const mark = (label: string, t: number) => console.log(String(Math.round(performance.now() - t)).padStart(6) + ' ms  ' + label + '   (t=' + Math.round(performance.now()) + ')');
let t = performance.now();
// heavy third-party first (as in server.ts import order it is #1)
await import('@google/genai'); mark('@google/genai', t);
t = performance.now(); await import('../../src/utils/proxy-helpers.ts'); mark('proxy-helpers.ts', t);
t = performance.now(); await import('../../src/utils/dsh-upstream-sync.ts'); mark('dsh-upstream-sync.ts (152KB source)', t);
t = performance.now(); await import('../../src/utils/dsh-client-patches.ts'); mark('dsh-client-patches.ts (243KB source)', t);
t = performance.now(); await import('../../ssh/index.ts'); mark('ssh/index.ts', t);
t = performance.now(); await import('../../src/utils/superagent-connectors.ts'); mark('superagent-connectors.ts', t);
t = performance.now(); await import('../../src/utils/superagent-group-hub.ts'); mark('superagent-group-hub.ts', t);
t = performance.now(); await import('../../src/utils/mcp-desktop-store.ts'); mark('mcp-desktop-store.ts', t);
t = performance.now(); await import('express'); mark('express (declared dep, imported anywhere?)', t);
t = performance.now(); await import('@modelcontextprotocol/sdk'); mark('@modelcontextprotocol/sdk', t);
console.log('T0 (node+tsx boot before first line) =', Math.round(T0), 'ms');
console.log('TOTAL                               =', Math.round(performance.now()), 'ms');

