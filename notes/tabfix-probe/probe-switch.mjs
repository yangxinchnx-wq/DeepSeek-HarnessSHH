// Probe 2: click the room tab, measure, then click back to the normal tab, measure.
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const URL = process.env.PROBE_URL || 'http://127.0.0.1:3000/';

const browser = await chromium.launch({ channel: 'msedge', headless: true });
const ctx = await browser.newContext({ viewport: { width: 1600, height: 900 } });
const page = await ctx.newPage();
page.on('pageerror', (e) => console.log('[pageerror]', String(e).slice(0, 200)));

await page.goto(URL, { waitUntil: 'domcontentloaded', timeout: 60000 });
await page.waitForTimeout(8000);

const measure = (label) =>
  page.evaluate((label) => {
    const q = (s) => document.querySelector(s);
    const rectOf = (el) => {
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) };
    };
    const header = q('header') || q('[class*="wSkVaW_header"]');
    const anchor = q('[data-dsh-harness-tabs-anchor="1"]');
    const bar = q('[data-dsh-harness-portal="tabs-bar"]');
    const root = q('[class*="wSkVaW_root"]');
    const barEl = bar;
    const tabs = barEl
      ? [...barEl.children].filter((c) => c.className.includes('wSkVaW_browserTab') && !c.className.includes('browserTabsBar') && !c.className.includes('Add'))
      : [];
    return {
      label,
      phase: root ? root.getAttribute('data-phase') : null,
      header: rectOf(header),
      anchor: rectOf(anchor),
      bar: rectOf(bar),
      barScroll: bar ? { scrollLeft: Math.round(bar.scrollLeft), scrollWidth: bar.scrollWidth, clientWidth: bar.clientWidth, overflow: getComputedStyle(bar).overflowX } : null,
      tabs: tabs.map((t) => ({ title: (t.textContent || '').trim().slice(0, 24), active: t.className.includes('Active'), rect: rectOf(t) })),
      roomBar: rectOf(q('[data-testid="dsh-group-room-native-bar"]')),
      scrollBody: rectOf(q('[data-conversation-scroll], [class*="wSkVaW_scrollBody"]')),
      activeSession: globalThis.__dshActiveSessionId || null,
      roomMode: (() => { const g = globalThis.__dshGroupHubStore; return g ? { activeRoomId: g.activeRoomId || null, activeRoomMode: !!g.activeRoomMode } : null; })(),
    };
  }, label);

console.log('[before]', JSON.stringify(await measure('normal-view'), null, 1));
await page.screenshot({ path: 'notes/tabfix-probe/02-normal.png' });

// Enter the group room by clicking its tab.
const roomTab = page.locator('[data-dsh-harness-portal="tabs-bar"] [class*="wSkVaW_browserTab"]', { hasText: '新建协同群 1' }).first();
await roomTab.click();
await page.waitForTimeout(2500);
console.log('[in-room]', JSON.stringify(await measure('group-room-view'), null, 1));
await page.screenshot({ path: 'notes/tabfix-probe/03-room.png' });

// Back to the normal session tab.
const sessTab = page.locator('[data-dsh-harness-portal="tabs-bar"] [class*="wSkVaW_browserTab"]', { hasText: '新会话' }).first();
await sessTab.click();
await page.waitForTimeout(2500);
console.log('[back]', JSON.stringify(await measure('back-to-normal'), null, 1));
await page.screenshot({ path: 'notes/tabfix-probe/04-back.png' });

await browser.close();
