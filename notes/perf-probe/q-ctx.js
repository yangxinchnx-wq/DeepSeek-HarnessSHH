(async () => {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const rows = [...document.querySelectorAll('.YDXeBa_sessionRow')];
  const row = rows.find((r) => /Cordis Plugin Architecture/.test(r.textContent || '') && r !== rows[0]) || rows[4];
  if (!row) return 'no row';
  const b = row.getBoundingClientRect();
  const x = b.left + b.width / 2, y = b.top + b.height / 2;
  const opts = { bubbles: true, cancelable: true, clientX: x, clientY: y, button: 2, buttons: 2 };
  row.dispatchEvent(new PointerEvent('pointerdown', { ...opts, pointerType: 'mouse' }));
  row.dispatchEvent(new MouseEvent('mousedown', opts));
  row.dispatchEvent(new PointerEvent('pointerup', { ...opts, pointerType: 'mouse', buttons: 0 }));
  row.dispatchEvent(new MouseEvent('mouseup', { ...opts, buttons: 0 }));
  row.dispatchEvent(new MouseEvent('contextmenu', { ...opts, buttons: 0 }));
  await sleep(600);
  const items = [...document.querySelectorAll('[role="menuitem"], [role="menu"] button')].map((el) => ({ role: el.getAttribute('role'), text: (el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 40), danger: /danger|destructive|delete|remove/i.test(String(el.className)) }));
  for (let i = 0; i < 2; i++) { for (const w of [document, window]) w.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); await sleep(150); }
  return JSON.stringify({ rowTitle: (row.textContent || '').trim().slice(0, 40), items }, null, 1);
})()