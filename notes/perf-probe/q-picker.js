(async () => {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const waitFor = async (fn, ms) => { const t0 = performance.now(); while (performance.now() - t0 < ms) { const v = fn(); if (v) return v; await sleep(80); } return null; };
  const trig = [...document.querySelectorAll('button')].find((b) => /^选择模型/.test(b.getAttribute('aria-label') || ''));
  if (!trig) return 'no trigger';
  for (let attempt = 0; attempt < 3; attempt++) {
    trig.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerType: 'mouse', button: 0 }));
    trig.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, button: 0 }));
    trig.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerType: 'mouse', button: 0 }));
    trig.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, button: 0 }));
    trig.click();
    const modelItem = await waitFor(() => [...document.querySelectorAll('[role="menuitem"]')].find((el) => /^模型/.test((el.textContent || '').trim())), 3000);
    if (!modelItem) { for (const w of [document, window]) w.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); await sleep(300); continue; }
    for (const type of ['pointermove', 'mouseover', 'mouseenter', 'mousemove']) modelItem.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerType: 'mouse' }));
    modelItem.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
    modelItem.click();
    await sleep(800);
    const all = [...document.querySelectorAll('[role="menuitem"],[role="menuitemradio"],[role="radio"],[role="option"]')];
    const out = all.map((el) => ({ role: el.getAttribute('role'), checked: el.getAttribute('aria-checked') || el.getAttribute('aria-current') || '', state: el.getAttribute('data-state') || '', text: (el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 70), data: [...el.attributes].filter((a) => a.name.startsWith('data-') || a.name === 'value').map((a) => a.name + '=' + a.value.slice(0, 60)).join(' ') }));
    const popTexts = [...document.querySelectorAll('[role="menu"],[role="listbox"],[data-radix-popper-content-wrapper]')].map((m) => (m.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 300));
    for (let i = 0; i < 2; i++) { for (const w of [document, window]) w.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); await sleep(200); }
    return JSON.stringify({ attempt, items: out, popTexts }, null, 1);
  }
  return 'menu never opened';
})()