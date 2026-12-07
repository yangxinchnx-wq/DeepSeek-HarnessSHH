(async () => {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const out = [];
  for (let round = 0; round < 4; round++) {
    const rows = [...document.querySelectorAll('.YDXeBa_sessionRow')];
    const row = rows.find((r) => /Cordis Plugin Architecture/.test(r.textContent || ''));
    if (!row) break;
    const b = row.getBoundingClientRect();
    const x = b.left + b.width / 2, y = b.top + b.height / 2;
    const opts = { bubbles: true, cancelable: true, clientX: x, clientY: y, clientX: x, clientY: y };
    row.dispatchEvent(new PointerEvent('pointerdown', { ...opts, pointerType: 'mouse', button: 2, buttons: 2 }));
    row.dispatchEvent(new MouseEvent('mousedown', { ...opts, button: 2, buttons: 2 }));
    row.dispatchEvent(new PointerEvent('pointerup', { ...opts, pointerType: 'mouse', buttons: 0 }));
    row.dispatchEvent(new MouseEvent('mouseup', { ...opts, buttons: 0 }));
    row.dispatchEvent(new MouseEvent('contextmenu', { ...opts, buttons: 0 }));
    let item = null;
    for (let i = 0; i < 20 && !item; i++) { await sleep(100); item = [...document.querySelectorAll('[role="menuitem"]')].find((el) => /归档会话/.test(el.textContent || '')); }
    if (!item) { out.push('menu item not found'); break; }
    item.click();
    await sleep(800);
    const dlg = document.querySelector('[role="dialog"], [role="alertdialog"]');
    out.push({ archived: (row.textContent || '').trim().slice(0, 30), dialog: dlg ? (dlg.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 120) : null });
    if (dlg) {
      const confirm = [...dlg.querySelectorAll('button')].find((bt) => /归档|确认|确定|删除/.test(bt.textContent || ''));
      if (confirm) { confirm.click(); await sleep(800); }
    }
  }
  await sleep(500);
  return JSON.stringify({ out, remaining: [...document.querySelectorAll('.YDXeBa_sessionRow')].map((r) => (r.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 30)) }, null, 1);
})()