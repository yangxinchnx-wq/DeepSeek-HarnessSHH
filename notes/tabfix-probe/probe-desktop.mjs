// Desktop probe: attach to the real Electron window via CDP, measure tabs-bar
// geometry across views using REAL input events (sidebar clicks).
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const browser = await chromium.connectOverCDP('http://127.0.0.1:9333');
const ctx = browser.contexts()[0];
const page = ctx.pages().find((p) => /127\.0\.0\.1:3000|localhost:3000/.test(p.url())) || ctx.pages()[0];
console.log('[page]', page.url(), '| title:', await page.title());
await page.waitForSelector('[data-dsh-harness-portal="tabs-bar"]', { timeout: 90000 });
await page.waitForTimeout(4000);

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
    return {
      label,
      desktopFlag: document.body.getAttribute('data-dsh-desktop'),
      phase: root ? root.getAttribute('data-phase') : null,
      header: rectOf(header),
      anchor: rectOf(q('[data-dsh-harness-tabs-anchor="1"]')),
      bar: rectOf(bar),
      windowW: window.innerWidth,
      roomMode: (() => { const g = globalThis.__dshGroupHubStore; return g ? { mode: !!g.activeRoomMode } : null; })(),
    };
  }, label);

console.log('[1 initial]', JSON.stringify(await measure('initial'), null, 1));

// Enter the group room via its sidebar row (real input events).
await page.locator('[data-testid^="workspace-group-room-"]', { hasText: '新建协同群' }).first().click({ timeout: 15000 });
await page.waitForTimeout(3000);
console.log('[2 room]', JSON.stringify(await measure('room'), null, 1));
await page.screenshot({ path: 'notes/tabfix-probe/desktop-room.png' });

// Back to a real conversation via its sidebar row.
await page.locator('[data-testid^="workspace-group-room-"] ~ *, aside *').filter({ hasText: '询问人工智能身份' }).first().click({ timeout: 15000 }).catch(async () => {
  await page.locator('text=询问人工智能身份').first().click({ timeout: 15000 });
});
await page.waitForTimeout(3000);
console.log('[3 normal-active]', JSON.stringify(await measure('normal-active'), null, 1));
await page.screenshot({ path: 'notes/tabfix-probe/desktop-normal.png' });

// And the hero home via the 新会话 sidebar row.
await page.locator('text=新会话').first().click({ timeout: 15000 });
await page.waitForTimeout(3000);
console.log('[4 hero-home]', JSON.stringify(await measure('hero-home'), null, 1));

console.log('[done] leaving the desktop app running; disconnecting.');
await browser.close(); // for connectOverCDP this only drops the automation connection
