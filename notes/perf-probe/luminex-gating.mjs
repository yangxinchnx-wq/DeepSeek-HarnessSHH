import fs from 'node:fs';
const t = fs.readFileSync('src/utils/luminex-theme.ts', 'utf8');
const lines = t.split('\n');
const hits = lines.map((l, i) => [i + 1, l]).filter(([, l]) => /\.wSkVaW_body\{[^}]*backdrop-filter|\.wSkVaW_body,|\.wSkVaW_body\{|\.pI_x6G_sidebarCol\{/.test(l));
for (const [i, l] of hits.slice(0, 12)) console.log(`${i}: ${l.trim().slice(0, 260)}`);
// find the rule that resets backdrop-filter to none and what selector gates it
const none = lines.map((l, i) => [i + 1, l]).filter(([, l]) => /backdrop-filter:\s*none/.test(l));
console.log(`\nbackdrop-filter:none occurrences: ${none.length}`);
for (const [i, l] of none.slice(0, 10)) { const m = /`([^`]{0,200})\{/.exec(l); console.log(`${i}: ${(m ? m[1] : l.trim()).slice(0, 220)}`); }
// any mode gating keywords near 'blur('
const modes = new Set([...t.matchAll(/data-dsh-preset1-mode=\\?"([a-z-]+)\\?"/g)].map((m) => m[1]));
console.log('\npreset1 modes referenced:', [...modes].join(', '));
