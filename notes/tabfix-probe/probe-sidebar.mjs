// Probe 5: use ONLY sidebar clicks (reliable) to switch views; measure each state.
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const URL = process.env.PROBE_URL || 'http://127.0.0.1:3000/';

const browser = await chromium.launch({ channel: 'msedge', headless: true });
const ctx = await browser.newContext({ viewport: { width: 1600, height: 900 } });
const page = await ctx.newPage();
page.on('pageerror', (e) => console.log('[pageerror]', String(e).slice(0, 200)));

await page.goto(URL, { waitUntil: 'domcontentloaded', timeout: 60000 });
await page.waitForTimeout(9000);

const measure = (label) =>
  page.evaluate((label) => {
    const q = (s) => document.querySelector(s);
    const rectOf = (el) => {
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) };
    };
    const bar = q('[data-dsh-harness-portal="tabs-bar"]');
    const header = q('header') || q('[class*="wSkVaW_header"]');
    const root = q('[class*="wSkVaW_root"]');
    const tabs = bar ? [...bar.querySelectorAll('[class*="wSkVaW_browserTab"]:not([class*="Add"]):not([class*="TabsBar"])')].filter((t) => Math.round(t.getBoundingClientRect().h) === 34) : [];
    return {
      label,
      phase: root ? root.getAttribute('data-phase') : null,
      header: rectOf(header),
      anchor: rectOf(q('[data-dsh-harness-tabs-anchor="1"]')),
      bar: rectOf(bar),
      tabs: tabs.map((t) => ({ t: (t.textContent || '').trim().slice(0, 14), a: t.className.includes('Active'), x: Math.round(t.getBoundingClientRect().x) })),
      roomBar: rectOf(q('[data-testid="dsh-group-room-native-bar"]')),
      roomMode: (() => { const g = globalThis.__dshGroupHubStore; return g ? { mode: !!g.activeRoomMode } : null; })(),
      active: globalThis.__dshActiveSessionId || null,
      title: document.title,
    };
  }, label);

console.log('[A home]', JSON.stringify(await measure('A'), null, 1));

// Open the real conversation via its sidebar row.
await page.locator('[class*="YDXeBa_sessionRow"], [class*="bhn1Oq_list"] [class*="session"]').filter({ hasText: '询问人工智能身份' }).first().click({ timeout: 8000 }).catch(async () => {
  // fallback: any element with that text inside the sidebar
  await page.locator('aside >> text=询问人工智能身份').first().click({ timeout: 8000 });
});
await page.waitForTimeout(3000);
console.log('[B normal-active]', JSON.stringify(await measure('B'), null, 1));
await page.screenshot({ path: 'notes/tabfix-probe/10-normal-active.png' });

// Enter the room via sidebar row.
await page.locator('[data-testid^="workspace-group-room-"]', { hasText: '新建协同群' }).first().click();
await page.waitForTimeout(3000);
console.log('[C room]', JSON.stringify(await measure('C'), null, 1));
await page.screenshot({ path: 'notes/tabfix-probe/11-room.png' });

// Back to the normal conversation via sidebar row.
await page.locator('aside >> text=询问人工智能身份').first().click({ timeout: 8000 });
await page.waitForTimeout(3000);
console.log('[D back]', JSON.stringify(await measure('D'), null, 1));
await page.screenshot({ path: 'notes/tabfix-probe/12-back.png' });

await browser.close();
