// ---------------------------------------------------------------------------
// 临时入口：官方执行主机（SSH exec-host）。
// 官方的主机选择器要 ~/.ssh/config 里存在具体 Host 别名后才会渲染；这里在
// 全局面板列表里加一个「SSH 主机」入口，打开小弹窗列出已有 Host 并可写入新
// Host（调 /api/dsh-exec-host/ssh-hosts）。等官方以后自己出入口时替换/删掉。
// ---------------------------------------------------------------------------
function mountExecHostEntry() {
  if (typeof document === "undefined" || !document.head) return;
  var styleId = "dsh-harness-exechost-entry-css";
  if (!document.getElementById(styleId)) {
    var style = document.createElement("style");
    style.id = styleId;
    style.textContent = [
      '.dsh-eh-entry{width:100%}',
      '.dsh-eh-entry .hHd-Xa_panelRow{width:100%;cursor:pointer}',
      '.dsh-eh-entry svg{width:16px;height:16px;display:block}',
      '.dsh-eh-overlay{position:fixed;inset:0;z-index:2147483000;background:rgba(15,23,42,.42);display:flex;align-items:center;justify-content:center;padding:24px;-webkit-app-region:no-drag}',
      '.dsh-eh-modal{width:540px;max-width:100%;max-height:86vh;overflow:auto;background:var(--dsw-alias-bg-layer-1,#fff);color:var(--dsw-alias-label-primary,#1f2430);border:1px solid var(--dsw-alias-border-l3,rgba(120,120,130,.24));border-radius:16px;box-shadow:0 24px 64px -16px rgba(15,23,42,.45),0 2px 8px rgba(15,23,42,.12);padding:20px 22px;font-family:inherit;font-size:13px;line-height:1.55;box-sizing:border-box}',
      '.dsh-eh-head{display:flex;align-items:flex-start;justify-content:space-between;gap:12px;margin-bottom:12px}',
      '.dsh-eh-title{font-size:16px;font-weight:700}',
      '.dsh-eh-sub{font-size:12px;color:var(--dsw-alias-label-tertiary,#8a8d99);margin-top:2px}',
      '.dsh-eh-close{width:28px;height:28px;border-radius:8px;border:0;background:transparent;color:var(--dsw-alias-label-secondary,#6b7385);font-size:18px;line-height:1;cursor:pointer;flex:none}',
      '.dsh-eh-close:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(0,0,0,.06))}',
      '.dsh-eh-note{background:var(--dsw-alias-bg-layer-2,#f2f4f8);border-radius:10px;padding:10px 12px;font-size:12px;color:var(--dsw-alias-label-secondary,#5b6377);margin-bottom:14px}',
      '.dsh-eh-sec{font-size:12px;font-weight:700;color:var(--dsw-alias-label-secondary,#5b6377);margin:14px 0 8px;letter-spacing:.2px}',
      '.dsh-eh-list{display:flex;flex-direction:column;gap:6px}',
      '.dsh-eh-hostrow{border:1px solid var(--dsw-alias-border-l3,rgba(120,120,130,.22));border-radius:10px;padding:8px 10px;background:var(--dsw-alias-bg-layer-1,#fff)}',
      '.dsh-eh-hostname{font-weight:600;font-size:13px}',
      '.dsh-eh-hostmeta{font-size:11.5px;color:var(--dsw-alias-label-tertiary,#8a8d99);word-break:break-all;margin-top:1px}',
      '.dsh-eh-empty{font-size:12px;color:var(--dsw-alias-label-tertiary,#8a8d99);padding:6px 2px}',
      '.dsh-eh-form{display:grid;grid-template-columns:1fr 1fr;gap:10px 12px}',
      '.dsh-eh-field{display:flex;flex-direction:column;gap:4px;font-size:12px;color:var(--dsw-alias-label-secondary,#5b6377)}',
      '.dsh-eh-field.dsh-eh-wide{grid-column:1 / -1}',
      '.dsh-eh-field input{height:34px;border-radius:10px;border:1px solid var(--dsw-alias-border-l3,rgba(120,120,130,.28));background:var(--dsw-alias-bg-layer-2,#f7f8fa);color:var(--dsw-alias-label-primary,#1f2430);padding:0 10px;font:inherit;font-size:13px;outline:none;box-sizing:border-box;min-width:0}',
      '.dsh-eh-field input:focus{border-color:var(--dsw-alias-state-business-primary,#4176e6);box-shadow:0 0 0 3px rgba(65,118,230,.16)}',
      '.dsh-eh-actions{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-top:16px}',
      '.dsh-eh-msg{flex:1;min-width:0;font-size:12px;color:var(--dsw-alias-label-tertiary,#8a8d99);word-break:break-word}',
      '.dsh-eh-msg-ok{color:#0f8a5f}',
      '.dsh-eh-msg-err{color:#d93025}',
      '.dsh-eh-primary{height:34px;padding:0 14px;border-radius:10px;border:0;background:var(--dsw-alias-state-business-primary,#4176e6);color:#fff;font:inherit;font-size:13px;font-weight:600;cursor:pointer;flex:none}',
      '.dsh-eh-primary:hover{filter:brightness(1.05)}',
      '.dsh-eh-primary:disabled{opacity:.55;cursor:not-allowed}',
    ].join(String.fromCharCode(10));
    document.head.appendChild(style);
  }

  var modalOpen = null;
  function closeModal() {
    if (!modalOpen) return;
    try { document.removeEventListener("keydown", modalOpen.onKey, true); } catch (_e) {}
    try { modalOpen.overlay.remove(); } catch (_e) {}
    modalOpen = null;
  }
  function renderHosts(listEl, hosts) {
    listEl.textContent = "";
    if (!hosts || hosts.length === 0) {
      var empty = document.createElement("div");
      empty.className = "dsh-eh-empty";
      empty.textContent = "还没有配置任何 Host。在下方添加一条，或手动编辑 ~/.ssh/config。";
      listEl.appendChild(empty);
      return;
    }
    hosts.forEach(function (h) {
      var row = document.createElement("div");
      row.className = "dsh-eh-hostrow";
      var name = document.createElement("div");
      name.className = "dsh-eh-hostname";
      name.textContent = h.alias;
      var meta = document.createElement("div");
      meta.className = "dsh-eh-hostmeta";
      var parts = [];
      if (h.user) parts.push(h.user + "@" + (h.hostName || h.alias));
      if (h.port && Number(h.port) !== 22) parts.push("端口 " + h.port);
      if (h.identityFile) parts.push("密钥 " + h.identityFile);
      if (!h.hostName) parts.push("未设置 HostName");
      meta.textContent = parts.join(" · ");
      row.appendChild(name);
      row.appendChild(meta);
      listEl.appendChild(row);
    });
  }
  function loadHosts(listEl) {
    fetch("/api/dsh-exec-host/ssh-hosts")
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (data) {
        if (data && data.ok) renderHosts(listEl, data.hosts);
      })
      .catch(function () {});
  }
  function openModal() {
    if (modalOpen) return;
    var overlay = document.createElement("div");
    overlay.className = "dsh-eh-overlay";
    overlay.setAttribute("data-dsh-exechost-overlay", "1");
    overlay.innerHTML = [
      '<div class="dsh-eh-modal" role="dialog" aria-modal="true" aria-label="SSH 执行主机">',
      '  <div class="dsh-eh-head">',
      '    <div><div class="dsh-eh-title">SSH 执行主机</div><div class="dsh-eh-sub">官方 exec-host · 临时入口</div></div>',
      '    <button type="button" class="dsh-eh-close" aria-label="关闭">×</button>',
      '  </div>',
      '  <div class="dsh-eh-note">官方的主机选择器在「新建会话」输入框行右侧，只有 ~/.ssh/config 里有具体 Host 别名时才会出现。在这里添加主机后，新开一个会话，点输入框行右侧的「本机 ⌄」就能选择它，并让它在该主机上运行工具调用。</div>',
      '  <div class="dsh-eh-sec">已发现的执行主机</div>',
      '  <div class="dsh-eh-list"></div>',
      '  <div class="dsh-eh-sec">添加 SSH 主机（写入 ~/.ssh/config）</div>',
      '  <div class="dsh-eh-form">',
      '    <label class="dsh-eh-field"><span>别名 Host *</span><input data-f="alias" placeholder="dev" autocomplete="off"></label>',
      '    <label class="dsh-eh-field"><span>主机地址 HostName *</span><input data-f="hostName" placeholder="192.168.1.100" autocomplete="off"></label>',
      '    <label class="dsh-eh-field"><span>用户名 User *</span><input data-f="user" placeholder="ubuntu" autocomplete="off"></label>',
      '    <label class="dsh-eh-field"><span>端口 Port</span><input data-f="port" placeholder="22" autocomplete="off"></label>',
      '    <label class="dsh-eh-field dsh-eh-wide"><span>私钥路径 IdentityFile</span><input data-f="identityFile" placeholder="~/.ssh/id_ed25519" autocomplete="off"></label>',
      '  </div>',
      '  <div class="dsh-eh-actions">',
      '    <div class="dsh-eh-msg" role="status"></div>',
      '    <button type="button" class="dsh-eh-primary">写入 ~/.ssh/config</button>',
      '  </div>',
      '</div>',
    ].join("");
    document.body.appendChild(overlay);
    var listEl = overlay.querySelector(".dsh-eh-list");
    var msgEl = overlay.querySelector(".dsh-eh-msg");
    var submitBtn = overlay.querySelector(".dsh-eh-primary");
    var onKey = function (ev) {
      if (ev.key === "Escape") {
        ev.stopPropagation();
        closeModal();
      }
    };
    modalOpen = { overlay: overlay, onKey: onKey };
    overlay.addEventListener("mousedown", function (ev) {
      if (ev.target === overlay) closeModal();
    });
    overlay.querySelector(".dsh-eh-close").addEventListener("click", closeModal);
    overlay.addEventListener("click", function (ev) { ev.stopPropagation(); });
    overlay.addEventListener("keydown", function (ev) { ev.stopPropagation(); });
    document.addEventListener("keydown", onKey, true);
    loadHosts(listEl);
    var inputs = {};
    overlay.querySelectorAll("input[data-f]").forEach(function (el) {
      inputs[el.getAttribute("data-f")] = el;
    });
    function setMsg(text, kind) {
      msgEl.textContent = text || "";
      msgEl.className = "dsh-eh-msg" + (kind ? " dsh-eh-msg-" + kind : "");
    }
    submitBtn.addEventListener("click", function () {
      var payload = {
        alias: (inputs.alias.value || "").trim(),
        hostName: (inputs.hostName.value || "").trim(),
        user: (inputs.user.value || "").trim(),
        port: (inputs.port.value || "").trim(),
        identityFile: (inputs.identityFile.value || "").trim(),
      };
      if (!payload.alias || !payload.hostName || !payload.user) {
        setMsg("请填写别名、主机地址和用户名", "err");
        return;
      }
      submitBtn.disabled = true;
      setMsg("正在写入…", "");
      fetch("/api/dsh-exec-host/ssh-hosts", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload),
      })
        .then(function (r) {
          return r.json().then(function (j) {
            return { ok: r.ok && j && j.ok, data: j };
          });
        })
        .then(function (res) {
          submitBtn.disabled = false;
          if (!res.ok) {
            setMsg((res.data && res.data.error) || "写入失败", "err");
            return;
          }
          setMsg("已写入 ~/.ssh/config。新开一个会话，输入框行右侧会出现「本机 ⌄」，点开即可选择「" + payload.alias + "」。", "ok");
          inputs.alias.value = "";
          inputs.hostName.value = "";
          inputs.user.value = "";
          inputs.port.value = "";
          inputs.identityFile.value = "";
          renderHosts(listEl, (res.data && res.data.hosts) || []);
        })
        .catch(function (err) {
          submitBtn.disabled = false;
          setMsg("请求失败：" + (err && err.message ? err.message : String(err)), "err");
        });
    });
    setTimeout(function () {
      try { inputs.alias.focus(); } catch (_e) {}
    }, 60);
  }
  function ensure() {
    try {
      var nav = document.querySelector('nav[aria-label="全局面板"]') || document.querySelector("nav");
      if (!nav) return;
      var existing = document.querySelectorAll('[data-dsh-exechost-entry="1"]');
      if (existing.length > 0) {
        var kept = null;
        for (var e = 0; e < existing.length; e++) {
          if (!kept && existing[e].isConnected && nav.contains(existing[e])) kept = existing[e];
        }
        for (var r = 0; r < existing.length; r++) {
          if (existing[r] !== kept) existing[r].remove();
        }
        if (kept) return;
      }
      var moreBtn = null;
      var buttons = nav.querySelectorAll("button");
      for (var b = 0; b < buttons.length; b++) {
        if (buttons[b].getAttribute("aria-label") === "更多" || (buttons[b].textContent || "").trim() === "更多") {
          moreBtn = buttons[b];
          break;
        }
      }
      var entry = document.createElement("div");
      entry.className = "hHd-Xa_panelEntry hHd-Xa_panelEntryWide dsh-eh-entry";
      entry.setAttribute("data-dsh-exechost-entry", "1");
      entry.innerHTML = '<button type="button" class="hHd-Xa_panelRow" aria-label="SSH 主机"><span class="hHd-Xa_panelGlyph" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="7" rx="2"></rect><rect x="3" y="13" width="18" height="7" rx="2"></rect><path d="M7 7.5h.01M7 16.5h.01"></path></svg></span><span class="hHd-Xa_panelTitle hHd-Xa_wide">SSH 主机</span></button>';
      entry.querySelector("button").addEventListener("click", function (ev) {
        ev.preventDefault();
        ev.stopPropagation();
        openModal();
      });
      var anchor = null;
      if (moreBtn) anchor = moreBtn.closest('[class*="_panelEntry"]') || moreBtn.parentElement;
      if (anchor && anchor.parentElement === nav) nav.insertBefore(entry, anchor);
      else nav.appendChild(entry);
    } catch (_e) {}
  }
  ensure();
  glueRuntimeRegister('intervals', setInterval(ensure, 1500));
}

registerHarnessFeature({
  id: "exec-host-ssh",
  flag: "execHostEntry",
  defaultEnabled: true,
  mount: function () { mountExecHostEntry(); },
});
