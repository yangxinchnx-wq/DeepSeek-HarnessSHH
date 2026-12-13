// Probe 4: measure header/bar in ACTIVE normal session, then switch to room, measure again.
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
    const headerKids = header ? [...header.children].map((c) => ({ cls: String(c.className).split(' ')[0] || '(anon)', ...rectOf(c) })) : [];
    return {
      label,
      phase: root ? root.getAttribute('data-phase') : null,
      header: rectOf(header),
      headerKids,
      anchor: rectOf(q('[data-dsh-harness-tabs-anchor="1"]')),
      bar: rectOf(bar),
      tabs: tabs.map((t) => ({ t: (t.textContent || '').trim().slice(0, 16), a: t.className.includes('Active'), ...rectOf(t) })),
      roomBar: rectOf(q('[data-testid="dsh-group-room-native-bar"]')),
      roomMode: (() => { const g = globalThis.__dshGroupHubStore; return g ? { mode: !!g.activeRoomMode } : null; })(),
      active: globalThis.__dshActiveSessionId || null,
    };
  }, label);

// 1) open the real conversation (active phase) by clicking its tab.
await page.locator('[data-dsh-harness-portal="tabs-bar"] [class*="wSkVaW_browserTab"]', { hasText: '询问人工智能身份' }).first().click();
await page.waitForTimeout(3000);
console.log('[A active-normal]', JSON.stringify(await measure('A'), null, 1));
await page.screenshot({ path: 'notes/tabfix-probe/06-active-normal.png' });

// 2) enter the group room from the sidebar.
await page.locator('[data-testid^="workspace-group-room-"]', { hasText: '新建协同群' }).first().click();
await page.waitForTimeout(3000);
console.log('[B room]', JSON.stringify(await measure('B'), null, 1));
await page.screenshot({ path: 'notes/tabfix-probe/07-room-from-active.png' });

// 3) back to the normal session tab.
await page.locator('[data-dsh-harness-portal="tabs-bar"] [class*="wSkVaW_browserTab"]', { hasText: '询问人工智能身份' }).first().click();
await page.waitForTimeout(3000);
console.log('[C back-normal]', JSON.stringify(await measure('C'), null, 1));
await page.screenshot({ path: 'notes/tabfix-probe/08-back-active.png' });

await browser.close();
