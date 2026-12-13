// Probe: measure tabs-bar geometry in normal-chat view vs group-room view.
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const URL = process.env.PROBE_URL || 'http://127.0.0.1:3000/';

const browser = await chromium.launch({ channel: 'msedge', headless: true });
const ctx = await browser.newContext({ viewport: { width: 1600, height: 900 } });
const page = await ctx.newPage();
page.on('console', (m) => { if (m.type() === 'error') console.log('[console.error]', m.text().slice(0, 300)); });
page.on('pageerror', (e) => console.log('[pageerror]', String(e).slice(0, 300)));

await page.goto(URL, { waitUntil: 'domcontentloaded', timeout: 60000 });
await page.waitForTimeout(8000); // let boot + plugins mount

const info = await page.evaluate(() => {
  const q = (s) => document.querySelector(s);
  const rectOf = (el) => {
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) };
  };
  const header = q('header') || q('[class*="wSkVaW_header"]');
  const anchor = q('[data-dsh-harness-tabs-anchor="1"]');
  const bar = q('[data-dsh-harness-portal="tabs-bar"]');
  const scrollBody = q('[data-conversation-scroll], [class*="wSkVaW_scrollBody"]');
  const root = q('[class*="wSkVaW_root"]');
  const tabs = [...(bar ? bar.querySelectorAll('[class*="wSkVaW_browserTab"]:not([class*="Add"])') : [])].map((t) => ({
    title: (t.textContent || '').trim().slice(0, 40),
    cls: t.className.includes('Active') ? 'active' : '',
    rect: rectOf(t),
  }));
  const barScroll = bar ? { scrollLeft: bar.scrollLeft, scrollWidth: bar.scrollWidth, clientWidth: bar.clientWidth } : null;
  return {
    phase: root ? root.getAttribute('data-phase') : null,
    header: rectOf(header),
    headerChildren: header ? [...header.children].map((c) => ({ tag: c.tagName, cls: String(c.className).slice(0, 60), rect: rectOf(c) })) : null,
    anchor: rectOf(anchor),
    bar: rectOf(bar),
    barScroll,
    tabs,
    scrollBody: rectOf(scrollBody),
    roomBar: rectOf(q('[data-testid="dsh-group-room-native-bar"]')),
    rooms: (() => { try { const g = globalThis.__dshGroupHubStore; return g && g.rooms ? g.rooms.map((r) => ({ id: r.id, name: r.name, bound: g.roomSessionMap ? g.roomSessionMap[r.id] : null })) : null; } catch (e) { return String(e); } })(),
    activeSession: (() => { try { return globalThis.__dshActiveSessionId || (globalThis.__dshBrowserTabsStore && globalThis.__dshBrowserTabsStore.activeSessionId) || null; } catch { return null; } })(),
  };
});
console.log(JSON.stringify(info, null, 1));
await page.screenshot({ path: 'notes/tabfix-probe/01-initial.png' });
await browser.close();
