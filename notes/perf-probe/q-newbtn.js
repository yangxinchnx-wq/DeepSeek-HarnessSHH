(() => {
  const btns = [...document.querySelectorAll('button, [role="button"]')].map((b) => ({
    t: (b.textContent || '').trim().slice(0, 16),
    aria: b.getAttribute('aria-label') || '',
    cls: String(b.className).slice(0, 40),
    title: b.getAttribute('title') || '',
  })).filter((b) => /新|new|create/i.test(b.t + b.aria + b.cls + b.title));
  const ns = document.querySelector('.hHd-Xa_newSession');
  return JSON.stringify({ btns, newSessionEl: ns ? { tag: ns.tagName, text: (ns.textContent || '').trim().slice(0, 20), aria: ns.getAttribute('aria-label'), visible: ns.getBoundingClientRect().width > 0 } : null });
})()
