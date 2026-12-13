// Probe 3: try both entry paths into the group room, capture console + geometry.
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const URL = process.env.PROBE_URL || 'http://127.0.0.1:3000/';

const browser = await chromium.launch({ channel: 'msedge', headless: true });
const ctx = await browser.newContext({ viewport: { width: 1600, height: 900 } });
const page = await ctx.newPage();
page.on('pageerror', (e) => console.log('[pageerror]', String(e).slice(0, 200)));
page.on('console', (m) => {
  const t = m.text();
  if (/tabs-bar|group|room|harness/i.test(t)) console.log('[console]', m.type(), t.slice(0, 250));
});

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
    const tabs = bar ? [...bar.querySelectorAll('[class*="wSkVaW_browserTab"]:not([class*="Add"]):not([class*="TabsBar"])')] : [];
    return {
      label,
      phase: root ? root.getAttribute('data-phase') : null,
      header: rectOf(header),
      anchor: rectOf(q('[data-dsh-harness-tabs-anchor="1"]')),
      bar: rectOf(bar),
      barScroll: bar ? { sl: Math.round(bar.scrollLeft), sw: bar.scrollWidth, cw: bar.clientWidth, ox: getComputedStyle(bar).overflowX } : null,
      tabs: tabs.map((t) => ({ t: (t.textContent || '').trim().slice(0, 16), a: t.className.includes('Active'), ...rectOf(t) })),
      roomBar: rectOf(q('[data-testid="dsh-group-room-native-bar"]')),
      roomMode: (() => { const g = globalThis.__dshGroupHubStore; return g ? { id: g.activeRoomId || null, mode: !!g.activeRoomMode } : null; })(),
      active: globalThis.__dshActiveSessionId || null,
    };
  }, label);

console.log('[A normal]', JSON.stringify(await measure('A'), null, 1));

// Path 1: click the room tab in the strip (dispatch real mouse events).
try {
  await page.locator('[data-dsh-harness-portal="tabs-bar"] [class*="wSkVaW_browserTab"]', { hasText: '新建协同群' }).first().click({ timeout: 5000 });
  await page.waitForTimeout(2500);
  console.log('[B after tab click]', JSON.stringify(await measure('B'), null, 1));
} catch (e) { console.log('[tab click failed]', String(e).slice(0, 150)); }

// Path 2 (if still not in room): click the sidebar room row.
const st = await page.evaluate(() => { const g = globalThis.__dshGroupHubStore; return g ? !!g.activeRoomMode : false; });
if (!st) {
  try {
    await page.locator('[data-testid^="workspace-group-room-"]', { hasText: '新建协同群' }).first().click({ timeout: 5000 });
    await page.waitForTimeout(2500);
    console.log('[C after sidebar click]', JSON.stringify(await measure('C'), null, 1));
  } catch (e) { console.log('[sidebar click failed]', String(e).slice(0, 150)); }
}
await page.screenshot({ path: 'notes/tabfix-probe/05-room-entry.png' });
await browser.close();
