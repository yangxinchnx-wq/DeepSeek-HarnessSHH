import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const browser = await chromium.launch({ channel: 'msedge', headless: true });
const page = await (await browser.newContext({ viewport: { width: 1600, height: 900 } })).newPage();
await page.goto('http://127.0.0.1:3000/', { waitUntil: 'domcontentloaded', timeout: 60000 });
await page.waitForTimeout(9000);
await page.locator('[class*="YDXeBa_sessionRow"], [class*="bhn1Oq_list"] [class*="session"]').filter({ hasText: '询问人工智能身份' }).first().click({ timeout: 15000 });
await page.waitForTimeout(3000);
const out = await page.evaluate(() => {
  const header = document.querySelector('header') || document.querySelector('[class*="wSkVaW_header"]');
  const rectOf = (el) => { const r = el.getBoundingClientRect(); return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) }; };
  const cs = (el, p) => getComputedStyle(el)[p];
  const walk = (el, depth) => {
    if (depth > 2 || !el) return [];
    return [...el.children].map((c) => ({
      d: depth,
      cls: String(c.className).split(' ').slice(0, 2).join(' ') || c.tagName,
      rect: rectOf(c),
      alignSelf: cs(c, 'alignSelf'),
      gridArea: cs(c, 'gridArea'),
      text: (c.textContent || '').trim().slice(0, 20),
      kids: walk(c, depth + 1),
    }));
  };
  return { header: rectOf(header), headerCS: { padding: cs(header, 'padding'), gridCols: cs(header, 'gridTemplateColumns'), gridRows: cs(header, 'gridTemplateRows'), align: cs(header, 'alignItems') }, kids: walk(header, 0) };
});
console.log(JSON.stringify(out, null, 1));
await browser.close();
