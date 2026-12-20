// ---------------------------------------------------------------------------
// Global-nav sidebar toggle: mounts an icon button right after the nav's 更多
// button and keeps it in sync with the right panel's expanded state.
//
// Opening/closing goes straight through the panel's own React actions
// (actions.setExpanded) read off the panel root's fiber — the native chrome
// buttons are unreliable here: the collapse control can be visually covered
// in the 开始 home state and clicking it is a no-op in some docked states,
// which left the panel impossible to close. The panel root carries
// data-sidebar-right-open="true" only while expanded, which is the one
// reliable open-state signal (the collapse button stays mounted after close).
// ---------------------------------------------------------------------------
var NAV_TOGGLE_SVG = '<svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true"><rect x="1.5" y="2.5" width="13" height="11" rx="2" stroke="currentColor" stroke-width="1.3"/><rect x="9.5" y="2.5" width="5" height="11" rx="1.4" fill="currentColor" opacity=".28"/></svg>';
function mountNavSidebarToggle() {
  var btn = null;
  function findMoreButton(nav) {
    if (!nav) return null;
    var buttons = Array.from(nav.querySelectorAll("button"));
    return buttons.find(function (b) {
      if (b.hasAttribute("data-dsh-nav-sidebar-toggle")) return false;
      var txt = (b.textContent || "").trim();
      var aria = (b.getAttribute("aria-label") || "").trim();
      return txt === "更多" || txt === "More" || aria === "更多" || aria === "More" || b.getAttribute("aria-haspopup") === "menu";
    }) || null;
  }
  function findNav() {
    return Array.from(document.querySelectorAll("nav")).find(function (n) {
      return findMoreButton(n);
    }) || null;
  }
  function rightPanelOpen() {
    var root = document.querySelector("[data-sidebar-right-panel]");
    return !!root && root.getAttribute("data-sidebar-right-open") === "true";
  }
  function panelActions() {
    var root = document.querySelector("[data-sidebar-right-panel]");
    var host = root ||
      document.querySelector("[data-sidebar-right-toggle]") ||
      document.querySelector("[data-sidebar-right-expand]");
    if (!host) return null;
    var fid = Object.keys(host).find(function (k) { return k.indexOf("__reactFiber$") === 0; });
    if (!fid) return null;
    for (var f = host[fid]; f; f = f.return) {
      var p = f.memoizedProps || {};
      if (p.actions && typeof p.actions.setExpanded === "function") {
        var sid = (root && root.getAttribute("data-sidebar-right-session")) ||
          (p.sessionId || "") ||
          (getDshBrowserTabsStore().activeSessionId || "");
        if (sid) return { actions: p.actions, sessionId: sid };
      }
    }
    return null;
  }
  function applyExpanded(open) {
    var via = panelActions();
    if (via) {
      try {
        via.actions.setExpanded(via.sessionId, open);
        return true;
      } catch (_e) {}
    }
    var native = open
      ? document.querySelector("[data-sidebar-right-expand]")
      : document.querySelector("[data-sidebar-right-toggle]");
    if (native) { native.click(); return true; }
    return false;
  }
  function createButton() {
    var el = document.createElement("button");
    el.type = "button";
    el.setAttribute("data-dsh-nav-sidebar-toggle", "closed");
    el.innerHTML = NAV_TOGGLE_SVG;
    el.addEventListener("click", function () {
      try { applyExpanded(!rightPanelOpen()); } catch (_e) {}
      setTimeout(sync, 250);
    });
    return el;
  }
  function sync() {
    if (!btn || !btn.isConnected) return;
    var open = rightPanelOpen();
    btn.setAttribute("data-dsh-nav-sidebar-toggle", open ? "open" : "closed");
    btn.setAttribute("aria-label", open ? "收起侧边栏" : "打开右侧边栏");
    btn.title = open ? "收起侧边栏" : "打开右侧边栏";
  }
  function positionBesideCornerSlider(host, toggle) {
    if (!btn || !host || !toggle) return;
    var hostRect = host.getBoundingClientRect();
    if (hostRect.width <= 0 || hostRect.height <= 0) return;
    var groove = toggle.querySelector(".dsh_cpt_groove_bg");
    var grooveRect = groove ? groove.getBoundingClientRect() : null;
    var anchorCenterY = 0;
    var anchorCenterX = 0;
    if (grooveRect && grooveRect.width > 0 && grooveRect.height > 0) {
      // Groove path starts at SVG (72, 36) and arcs down-right to (204, 168),
      // so grooveRect.left & grooveRect.top give the exact screen center of the top slider endpoint.
      anchorCenterX = grooveRect.left;
      anchorCenterY = grooveRect.top;
    } else {
      var tr = toggle.getBoundingClientRect();
      if (tr.width <= 0) return;
      anchorCenterX = tr.left + tr.width * (72 / 240);
      anchorCenterY = tr.top + tr.height * (36 / 240);
    }
    var btnSize = 36;
    // Capsule half-width in screen px is ~28.5px (68 * 1.1633 * 0.72 / 2); add a crisp 12px horizontal gap.
    var desiredRight = Math.round((hostRect.right - anchorCenterX) + 40.5);
    var desiredTop = Math.round((anchorCenterY - hostRect.top) - btnSize / 2);
    var rightStr = desiredRight + "px";
    var topStr = desiredTop + "px";
    if (btn.style.right !== rightStr) btn.style.right = rightStr;
    if (btn.style.top !== topStr) btn.style.top = topStr;
    if (btn.style.left) btn.style.left = "";
  }
  function ensure() {
    var nav = findNav();
    var more = findMoreButton(nav);
    if (!more) return;
    if (!btn) btn = createButton();
    if (btn.hasAttribute("data-dsh-nav-toggle-dock")) {
      btn.removeAttribute("data-dsh-nav-toggle-dock");
      btn.style.top = "";
      btn.style.right = "";
      btn.style.left = "";
    }
    if (btn.isConnected && btn.parentElement === more.parentElement) {
      if (more.nextElementSibling !== btn) more.parentElement.insertBefore(btn, more.nextElementSibling);
      sync();
      return;
    }
    if (more.nextElementSibling) more.parentElement.insertBefore(btn, more.nextElementSibling);
    else more.parentElement.appendChild(btn);
    sync();
  }
  glueRuntimeRegister('intervals', setInterval(function () {
    try { ensure(); } catch (_e) {}
  }, 350));
  window.addEventListener("resize", function () {
    requestAnimationFrame(function () { try { ensure(); } catch (_e) {} });
  });
  if (document.body) ensure();
  else document.addEventListener("DOMContentLoaded", function () { ensure(); });
}

// 插件默认在 plugin.json 里停用（enabled:false）；启用后即挂载。
registerHarnessFeature({
  id: "nav-sidebar-toggle",
  flag: "navToggle",
  defaultEnabled: true,
  mount: function () { mountNavSidebarToggle(); },
});
