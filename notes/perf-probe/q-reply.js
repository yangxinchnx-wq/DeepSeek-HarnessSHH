(() => {
  const sb = [...document.querySelectorAll('[class*="wSkVaW_scrollBody"]')].sort((a, b) => b.scrollHeight - a.scrollHeight)[0];
  const t = sb ? (sb.textContent || '').trim() : '';
  return JSON.stringify({
    isCannedLocalReply: /DeepSeek Harness — Cordis Plugin Architecture/.test(t) || /Cordis Plugin Architecture/.test(t),
    len: t.length,
    head: t.slice(0, 160),
    hasUserPrompt: /\[性能测试\]/.test(t),
  });
})()
