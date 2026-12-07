(async () => {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const rows = [...document.querySelectorAll('.YDXeBa_sessionRow')];
  const row = rows.find((r) => /帧率定义/.test(r.textContent || ''));
  if (!row) return 'no test session row';
  const b = row.getBoundingClientRect();
  const x = b.left + b.width / 2, y = b.top + b.height / 2;
  const opts = { bubbles: true, cancelable: true, clientX: x, clientY: y };
  row.dispatchEvent(new PointerEvent('pointerdown', { ...opts, pointerType: 'mouse', button: 2, buttons: 2 }));
  row.dispatchEvent(new MouseEvent('mousedown', { ...opts, button: 2, buttons: 2 }));
  row.dispatchEvent(new PointerEvent('pointerup', { ...opts, pointerType: 'mouse', buttons: 0 }));
  row.dispatchEvent(new MouseEvent('mouseup', { ...opts, buttons: 0 }));
  row.dispatchEvent(new MouseEvent('contextmenu', { ...opts, buttons: 0 }));
  let item = null;
  for (let i = 0; i < 20 && !item; i++) { await sleep(100); item = [...document.querySelectorAll('[role="menuitem"]')].find((el) => /归档会话/.test(el.textContent || '')); }
  if (!item) return 'menu item not found';
  item.click();
  await sleep(900);
  return JSON.stringify({ archived: true, remaining: [...document.querySelectorAll('.YDXeBa_sessionRow')].map((r) => (r.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 24)) });
})()
