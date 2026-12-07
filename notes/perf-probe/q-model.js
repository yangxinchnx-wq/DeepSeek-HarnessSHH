(() => {
  const txt = (el) => (el && el.textContent || '').trim();
  const labels = [...document.querySelectorAll('.SVAs4q_label, [data-slot="conversation.session.header.actions"] span, [class*="model"] [class*="label"], [class*="Model"]')].map((el) => ({ cls: String(el.className).slice(0, 40), t: txt(el).slice(0, 40) })).filter((x) => x.t).slice(0, 12);
  const modelish = [...document.querySelectorAll('button, [role="button"], [role="combobox"]')].map((b) => ({ aria: b.getAttribute('aria-label') || '', t: txt(b).slice(0, 30), cls: String(b.className).slice(0, 40) })).filter((x) => /model|模型|reasoner|deepseek-|chat|网关|gateway|local/i.test(x.aria + x.t + x.cls)).slice(0, 12);
  const composerRow = document.querySelector('.uV2eYG_dock');
  return JSON.stringify({ labels, modelish, dockText: composerRow ? txt(composerRow).slice(0, 160) : null }, null, 1);
})()
