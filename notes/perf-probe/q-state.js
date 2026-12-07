(() => {
  const rows = [...document.querySelectorAll('.YDXeBa_sessionRow')].map((r) => (r.textContent || '').trim().slice(0, 24) + (r.className.includes('selected') || r.getAttribute('aria-current') === 'true' ? ' [active]' : ''));
  const c = document.querySelector('[data-home-whale]');
  const sb = document.querySelector('[class*="wSkVaW_scrollBody"]');
  return JSON.stringify({
    rows,
    whale: c ? Math.round(c.getBoundingClientRect().width) + 'x' + Math.round(c.getBoundingClientRect().height) + ' parentDisplay=' + getComputedStyle(c.parentElement).display + ' opacity=' + getComputedStyle(c).opacity : null,
    scroll: sb ? sb.scrollHeight + '/' + sb.clientHeight : null,
    nodes: document.getElementsByTagName('*').length,
  });
})()
