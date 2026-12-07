(() => {
  const rows = [...document.querySelectorAll('.YDXeBa_sessionRow')].map((r, i) => ({
    i,
    title: (r.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 60),
    active: r.getAttribute('aria-current') === 'true' || r.className.includes('selected'),
    key: r.getAttribute('data-row-key') || r.getAttribute('data-session-id') || '',
  }));
  return JSON.stringify(rows, null, 1);
})()
