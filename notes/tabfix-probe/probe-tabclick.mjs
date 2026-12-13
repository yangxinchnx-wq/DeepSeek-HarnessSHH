import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const browser = await chromium.launch({ channel: 'msedge', headless: true });
const page = await (await browser.newContext({ viewport: { width: 1600, height: 900 } })).newPage();
await page.goto('http://127.0.0.1:3000/', { waitUntil: 'domcontentloaded', timeout: 60000 });
await page.waitForTimeout(9000);
// JS-dispatched click on the room tab chip.
const r = await page.evaluate(() => {
  const bar = document.querySelector('[data-dsh-harness-portal="tabs-bar"]');
  const tab = [...bar.querySelectorAll('[class*="wSkVaW_browserTab"]:not([class*="Add"]):not([class*="TabsBar"])')]
    .find((t) => (t.textContent || '').includes('新建协同群') && Math.round(t.getBoundingClientRect().h) === 34);
  if (!tab) return { found: false };
  tab.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, view: window }));
  return { found: true, cls: tab.className.slice(0, 60) };
});
await page.waitForTimeout(2500);
const after = await page.evaluate(() => {
  const g = globalThis.__dshGroupHubStore;
  return { roomMode: g ? !!g.activeRoomMode : null, active: globalThis.__dshActiveSessionId || null };
});
console.log(JSON.stringify({ dispatched: r, after }, null, 1));
await browser.close();
