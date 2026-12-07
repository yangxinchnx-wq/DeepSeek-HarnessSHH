import fs from 'node:fs';
const t = fs.readFileSync('node_modules/dsh-harness-community/client.js', 'utf8');
const i = t.indexOf('var LUMINEX_CSS = ');
const j = t.indexOf('var luminexRuntime', i);
const region = t.slice(i, j);
let css = '';
for (const m of region.matchAll(/"(?:[^"\\]|\\.)*"/g)) { try { css += JSON.parse(m[0]); } catch {} }
const cnt = (re) => (css.match(re) || []).length;
console.log(`client.js ${(t.length/1024).toFixed(0)} KB; LUMINEX_CSS region ${(region.length/1024).toFixed(0)} KB → decoded CSS ${(css.length/1024).toFixed(0)} KB (${cnt(/\{/g)} rules)`);
console.log(`!important=${cnt(/!important/g)} backdrop-filter=${cnt(/backdrop-filter/g)} box-shadow=${cnt(/box-shadow/g)} filter blur=${cnt(/filter:\s*blur/g)} transition=${cnt(/transition\s*:/g)} @keyframes=${cnt(/@keyframes/g)} background-image=${cnt(/background-image/g)} data:image=${cnt(/data:image/g)}`);
const uris = css.match(/data:image\/[a-z+]+;base64,[A-Za-z0-9+\/=]{200,}/g) || [];
console.log(`data URIs: ${uris.length}, total ${(uris.reduce((a, u) => a + u.length, 0)/1024).toFixed(0)} KB`);
const sel = [...css.matchAll(/([^{}]{1,300})\{[^{}]*backdrop-filter/g)].map((m) => m[1].trim().split('\n').pop().slice(-150));
console.log(`backdrop-filter selectors (${sel.length}):`); for (const s of sel) console.log('   ', s);
const blurs = [...css.matchAll(/backdrop-filter:\s*([^;]+);/g)].map((m) => m[1]);
console.log('blur values:', [...new Set(blurs)].join(' | '));
console.log('keyframes:', [...css.matchAll(/@keyframes\s+([a-zA-Z0-9_-]+)/g)].map((m) => m[1]).join(', ') || '(none)');
console.log(`[class*= selectors: ${cnt(/\[class\*=/g)}, :has(: ${cnt(/:has\(/g)}, * selectors: ${cnt(/(^|[\s,>])\*(?=[\s,{:.#\[])/g)}`);
// per-preset split
for (const p of ['preset-1', 'preset-2', 'preset-3']) console.log(`  rules mentioning ${p}: ${cnt(new RegExp(p, 'g'))}`);
