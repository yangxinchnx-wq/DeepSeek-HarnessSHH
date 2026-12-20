// 顶部浏览器式标签栏插件（客户端片段）。
/*__BLOCK_TABS__*/
registerHarnessCss("tabs-bar", /*__BROWSER_TAB_CSS__*/);

// ---------------------------------------------------------------------------
// Browser task tabs bar portal (above the conversation header).
// ---------------------------------------------------------------------------
// ---------------------------------------------------------------------------
// Room tab close confirmation: closing a room tab deletes the whole group on
// the server (removeRoomOptimistic → DELETE /rooms/:id). An accidental × click
// must not wipe a group, so gate it behind an explicit in-app dialog
// (Esc / backdrop / 取消 abort; 删除群组 proceeds). 2026-12-15 用户要求。
// ---------------------------------------------------------------------------
function showRoomCloseConfirm(roomName, onConfirm) {
  if (typeof document === "undefined" || !document.body) { onConfirm(); return; }
  try {
    document.querySelectorAll('[data-dsh-room-confirm="1"]').forEach(function (el) { el.remove(); });
  } catch (_e) {}
  var wrap = document.createElement("div");
  wrap.setAttribute("data-dsh-room-confirm", "1");
  wrap.style.cssText = "position:fixed;inset:0;z-index:2147483000;background:rgba(15,18,22,.45);display:flex;align-items:center;justify-content:center;";
  var card = document.createElement("div");
  card.style.cssText = "background:var(--dsw-alias-bg-1,#ffffff);color:var(--dsw-alias-text-1,#21313d);border-radius:14px;padding:20px 22px;width:min(400px,86vw);box-shadow:0 16px 48px rgba(0,0,0,.28);font-size:14px;line-height:1.65;";
  var title = document.createElement("div");
  title.style.cssText = "font-weight:600;font-size:15px;margin-bottom:6px;";
  title.textContent = "删除群组「" + roomName + "」？";
  var desc = document.createElement("div");
  desc.style.cssText = "opacity:.72;margin-bottom:18px;";
  desc.textContent = "关闭房间标签会永久删除该协同群（含其消息记录），此操作不可撤销。";
  var btnRow = document.createElement("div");
  btnRow.style.cssText = "display:flex;gap:10px;justify-content:flex-end;";
  var cancelBtn = document.createElement("button");
  cancelBtn.type = "button";
  cancelBtn.textContent = "取消";
  cancelBtn.style.cssText = "padding:7px 18px;border-radius:9px;border:1px solid rgba(127,127,127,.4);background:transparent;color:inherit;cursor:pointer;font-size:13px;";
  var delBtn = document.createElement("button");
  delBtn.type = "button";
  delBtn.textContent = "删除群组";
  delBtn.style.cssText = "padding:7px 18px;border-radius:9px;border:none;background:#e5484d;color:#fff;cursor:pointer;font-size:13px;font-weight:600;";
  var close = function () {
    try { document.removeEventListener("keydown", onKey, true); } catch (_e) {}
    try { wrap.remove(); } catch (_e) {}
  };
  var onKey = function (e) {
    if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); close(); }
  };
  cancelBtn.addEventListener("click", close);
  wrap.addEventListener("click", function (e) { if (e.target === wrap) close(); });
  delBtn.addEventListener("click", function () { close(); onConfirm(); });
  document.addEventListener("keydown", onKey, true);
  btnRow.appendChild(cancelBtn);
  btnRow.appendChild(delBtn);
  card.appendChild(title);
  card.appendChild(desc);
  card.appendChild(btnRow);
  wrap.appendChild(card);
  document.body.appendChild(wrap);
  try { cancelBtn.focus(); } catch (_e) {}
}

function mountTabsBar(ctx) {
  if (!globalThis.__dshBrowserTabsStore) getDshBrowserTabsStore();
  var helpers = resolveWorkspaceHelpers(ctx);
  var sessStoreRef = function () {
    var uw = svc.uiWorkspace || {};
    return (uw.sessions && uw.sessions.list) || null;
  };
  var wsStoreRef = function () {
    var uw = svc.uiWorkspace || {};
    return (uw.workspaces && uw.workspaces.list) || null;
  };
  var storeSubscribe = function (ref) {
    return function (cb) {
      var unsub = null;
      var poll = null;
      if (typeof glueRuntimeRegister === 'function') { /* poll 由 attach 成功后自行 clearInterval，登记防泄漏 */ }
      var attach = function () {
        try {
          var st = ref();
          if (st && typeof st.subscribe === "function") {
            if (poll) { clearInterval(poll); poll = null; }
            unsub = st.subscribe(cb);
            cb();
            return true;
          }
        } catch (_e) {}
        return false;
      };
      if (!attach()) {
        poll = setInterval(attach, 50);
      }
      return function () {
        if (poll) { clearInterval(poll); poll = null; }
        try { if (typeof unsub === "function") unsub(); } catch (_e) {}
      };
    };
  };
  var EMPTY_SESSIONS = { byId: {}, ids: [] };
  var EMPTY_WORKSPACES = { items: [], archivedSessionIds: [] };
  var useSessions = serviceHook(function () {
    try {
      var st = sessStoreRef();
      var snap = st && st.getSnapshot();
      return snap || EMPTY_SESSIONS;
    } catch (_e) { return EMPTY_SESSIONS; }
  }, storeSubscribe(sessStoreRef));
  var useWorkspaces = serviceHook(function () {
    try {
      var st = wsStoreRef();
      var snap = st && st.getSnapshot();
      return snap || EMPTY_WORKSPACES;
    } catch (_e) { return EMPTY_WORKSPACES; }
  }, storeSubscribe(wsStoreRef));
  portalMount({
    name: "tabs-bar",
    hostTag: "div",
    preserveRoot: true,
    render: function () {
      var openById = function (sessionId) {
        try {
          if (!sessionId) return;
          var tabStore = getDshBrowserTabsStore();
          var gStore = globalThis.__dshGroupHubStore || (typeof getDshGroupHubStore === "function" ? getDshGroupHubStore() : null);
          if (typeof sessionId === "string" && sessionId.indexOf("__room__:") === 0) {
            var targetRoomId = sessionId.slice("__room__:".length);
            if (targetRoomId && gStore && typeof gStore.enterGroupRoom === "function") {
              var liveHelpersForRoom = resolveWorkspaceHelpers(ctx);
              gStore.enterGroupRoom(targetRoomId, liveHelpersForRoom);
            }
            return;
          }
          var uw = svc.uiWorkspace || {};
          var sessSnap = uw.sessions && uw.sessions.list && uw.sessions.list.getSnapshot && uw.sessions.list.getSnapshot();
          if (sessSnap && sessSnap.byId && !sessSnap.byId[sessionId]) {
            var staleIdx = tabStore.order.indexOf(sessionId);
            if (staleIdx !== -1) tabStore.order.splice(staleIdx, 1);
            tabStore.emit(true);
            return;
          }
          var currentSel = uw.selection && uw.selection.getSnapshot && uw.selection.getSnapshot();
          var prevId = (currentSel && currentSel.sessionId) || tabStore.activeSessionId || globalThis.__dshActiveSessionId;
          tabStore.noTabsHomeMode = false;
          tabStore.optimisticActiveId = void 0;
          tabStore.closedIds.delete(sessionId);
          tabStore.activeSessionId = sessionId;
          globalThis.__dshActiveSessionId = sessionId;
          globalThis.__dshMainRetainedSessionId = sessionId;
          if (prevId && prevId !== sessionId && typeof globalThis.__dshTriggerSessionTransition === "function") {
            globalThis.__dshTriggerSessionTransition(prevId, sessionId, "tabs");
          }
          tabStore.emit(true);
          if (gStore && typeof gStore.syncActiveTabSession === "function") {
            gStore.syncActiveTabSession(sessionId);
          }
          if (typeof globalThis.__dshSelectMainPanel === "function") {
            globalThis.__dshSelectMainPanel(null);
          }
          if (typeof uw.openSession === "function") return uw.openSession(sessionId);
          var sel = uw.selection;
          if (sel && typeof sel.set === "function") return sel.set({ sessionId: sessionId });
          if (sel && typeof sel.update === "function") return sel.update(function () { return { sessionId: sessionId }; });
        } catch (e) {
          harnessLog("open session", e);
        }
      };
      var closeTabFnRaw = function (id, currentTabIds, activeSessionId) {
        var tabStore = getDshBrowserTabsStore();
        var gStore = globalThis.__dshGroupHubStore;
        var uw = svc.uiWorkspace || {};
        var isRoomTab = typeof id === "string" && id.indexOf("__room__:") === 0;
        var roomId = isRoomTab ? id.slice("__room__:".length) : null;
        var isOptTab = typeof id === "string" && id.indexOf("__opt_tab_") === 0;
        var list = Array.isArray(currentTabIds) ? currentTabIds.slice() : tabStore.order.slice();
        var isActive = isRoomTab
          ? Boolean((gStore && gStore.activeRoomMode && gStore.activeRoomId === roomId) || id === activeSessionId)
          : id === (activeSessionId || tabStore.activeSessionId || globalThis.__dshMainRetainedSessionId || "");
        var boundSid = isRoomTab && roomId && gStore && gStore.roomSessionMap ? gStore.roomSessionMap[roomId] : null;
        tabStore.closedIds.add(id);
        if (isRoomTab && roomId) {
          tabStore.optimisticTabs.forEach(function (meta, optKey) {
            if (meta && meta.roomId === roomId) {
              tabStore.optimisticTabs.delete(optKey);
              if (tabStore.optimisticActiveId === optKey) tabStore.optimisticActiveId = void 0;
            }
          });
          if (boundSid) {
            tabStore.closedIds.add(boundSid);
            // 2026-12-18（用户反馈「对话丢失」）：关闭群房间标签不再归档绑定的
            // 会话——群对话曾被静默归档后从侧栏消失。解绑即可，会话保留在侧栏。
          }
          if (gStore && typeof gStore.removeRoomOptimistic === "function") {
            gStore.removeRoomOptimistic(roomId);
          } else if (boundSid && gStore && typeof gStore.unbindSession === "function") {
            gStore.unbindSession(boundSid);
          }
        } else {
          if (gStore && typeof gStore.unbindSession === "function") {
            gStore.unbindSession(id);
          }
          // 2026-12-18（用户反馈「对话丢失」）：关闭标签不再服务端归档会话，
          // 只做内存态关闭（closedIds，重启即恢复）；归档仅由行菜单显式触发。
        }
        if (tabStore.optimisticTabs.has(id)) {
          tabStore.optimisticTabs.delete(id);
          if (tabStore.optimisticActiveId === id) tabStore.optimisticActiveId = void 0;
        }
        var oi = tabStore.order.indexOf(id);
        if (oi !== -1) tabStore.order.splice(oi, 1);
        var remaining = list.filter(function (t) {
          return t !== id && !tabStore.closedIds.has(t) && String(t).indexOf("__opt_tab_") !== 0;
        });
        if (isActive) {
          if (isRoomTab && gStore && typeof gStore.leaveGroupRoom === "function") {
            gStore.leaveGroupRoom();
          }
          if (remaining.length > 0) {
            var closedIdx = list.indexOf(id);
            var pick = remaining[Math.max(0, Math.min(closedIdx === -1 ? remaining.length - 1 : closedIdx, remaining.length - 1))];
            try { openById(pick); } catch (e) { harnessLog("closeTab.open", e); }
          } else {
            tabStore.noTabsHomeMode = true;
            tabStore.activeSessionId = "";
            tabStore.optimisticActiveId = void 0;
            globalThis.__dshActiveSessionId = void 0;
            globalThis.__dshMainRetainedSessionId = void 0;
            try {
              if (typeof uw.clearMain === "function") uw.clearMain();
            } catch (e) { harnessLog("closeTab.clearMain", e); }
          }
        }
        tabStore.emit(true);
      };
      // 房间标签的关闭先过确认弹层：× 一点就服务端删房间太危险（2026-12-15 用户要求）
      var closeTabFn = function (id, currentTabIds, activeSessionId) {
        var isRoomTabId = typeof id === "string" && id.indexOf("__room__:") === 0;
        if (!isRoomTabId) return closeTabFnRaw(id, currentTabIds, activeSessionId);
        var roomIdForConfirm = id.slice("__room__:".length);
        var gStoreC = globalThis.__dshGroupHubStore || (typeof getDshGroupHubStore === "function" ? getDshGroupHubStore() : null);
        var roomRow = ((gStoreC && gStoreC.rooms) || []).find(function (r) { return r && r.id === roomIdForConfirm; });
        showRoomCloseConfirm((roomRow && roomRow.name) || "该协同群", function () {
          closeTabFnRaw(id, currentTabIds, activeSessionId);
        });
      };
      globalThis.__dshCloseTab = closeTabFn;
      return react.createElement(BrowserTaskTabsBar, {
        sessionId: void 0,
        useSessions: useSessions,
        useWorkspaces: useWorkspaces,
        open: openById,
        createNewTab: function (opt, opts) {
          return globalThis.__dshCreateNewTab(opt, opts);
        },
        closeTab: closeTabFn,
        renameTab: function (id, title) {
          var trimmed = (title || "").trim();
          if (!trimmed) return;
          var tabStore = getDshBrowserTabsStore();
          tabStore.setCustomTitle(id, trimmed);
          if (tabStore.optimisticTabs.has(id)) return;
          try {
            var sess = (svc.uiWorkspace && svc.uiWorkspace.sessions) || svc.sessions;
            if (sess && typeof sess.using === "function") {
              sess.using(id, { source: "workspaceOperation" }, function (reference) {
                return reference.binding.session.rename(trimmed);
              }).catch(function () {});
            }
          } catch (_e) {}
        },
        tWorkspace: function (k) {
          try {
            if (svc.locale && typeof svc.locale.bind === "function") {
              var v = svc.locale.bind("workspace")(k);
              if (v && v !== k) return v;
            }
          } catch (_e) {}
          if (k === "session.new") return "新会话";
          if (k === "workspace.defaultName") return "默认工作区";
          return k;
        },
      });
    },
    findAnchor: function () {
      // App-level top bar: the session tab strip is the ONLY thing in it. It sits
      // at <body> level — outside the conversation header — so the header renders
      // the upstream title row + view pills and the native window buttons keep
      // their reserved top-right corner without overlapping any control.
      if (!document.body) return null;
      var existing = document.querySelector('body > [data-dsh-harness-tabs-anchor="1"]');
      if (existing) {
        syncTabBarLeft(existing);
        return existing;
      }
      // Drop the legacy in-header anchor from older builds.
      var stale = document.querySelector('header > [data-dsh-harness-tabs-anchor="1"]');
      if (stale && stale.parentNode) stale.parentNode.removeChild(stale);
      var bar = document.createElement("div");
      bar.setAttribute("data-dsh-harness-tabs-anchor", "1");
      document.body.appendChild(bar);
      syncTabBarLeft(bar);
      return bar;
    },
  });
}

// The title strip starts at the sidebar's right edge (its left part belongs to
// the sidebar's own logo/new-session row), so its inset follows the live column
// width — sidebar resize and collapse both move it.
var tabBarLeftObserver = null;
function syncTabBarLeft(bar) {
  var side = document.querySelector(".pI_x6G_sidebarCol");
  if (!side) {
    // Layout not mounted yet: retry briefly instead of pinning left:0 forever.
    if (!bar.__dshTabBarRetry) {
      bar.__dshTabBarRetry = setInterval(function () {
        if (syncTabBarLeft(bar)) {
          clearInterval(bar.__dshTabBarRetry);
          bar.__dshTabBarRetry = 0;
        }
      }, 200);
      setTimeout(function () {
        if (bar.__dshTabBarRetry) {
          clearInterval(bar.__dshTabBarRetry);
          bar.__dshTabBarRetry = 0;
        }
      }, 20000);
    }
    return false;
  }
  var apply = function () {
    try {
      var w = Math.round(side.getBoundingClientRect().width);
      bar.style.setProperty("--dsh-tabbar-left", Math.max(0, w) + "px");
    } catch (_e) {}
  };
  apply();
  try {
    if (tabBarLeftObserver) tabBarLeftObserver.disconnect();
    if (typeof ResizeObserver === "function") {
      tabBarLeftObserver = new ResizeObserver(apply);
      glueRuntimeRegister('observers', tabBarLeftObserver);
      tabBarLeftObserver.observe(side);
    }
  } catch (_e) {}
  return true;
}

registerHarnessFeature({
  id: "tabs-bar",
  flag: "tabs",
  defaultEnabled: true,
  mount: function (ctx) {
    if (!globalThis.__dshBrowserTabsStore) getDshBrowserTabsStore();
    try {
      ctx.inject(["sessions", "uiWorkspace", "uiConversation", "layout"], function (host) {
        try {
          var tabsStore = getDshBrowserTabsStore();
          var syncActiveSession = function () {
            try {
              var uwNow = svc.uiWorkspace || {};
              var snap = uwNow.selection && uwNow.selection.getSnapshot && uwNow.selection.getSnapshot();
              var id = (snap && snap.sessionId) || "";
              // 新建标签占位在途时，selection 可能仍停留在创建前的旧会话上；
              // 此时不要清掉 optimisticActiveId，否则高亮会先闪回旧会话再跳回新标签（顶部栏抖动）。
              var optActiveNow = tabsStore.optimisticActiveId;
              if (id && optActiveNow) {
                var optMetaNow = tabsStore.optimisticTabs && tabsStore.optimisticTabs.get(optActiveNow);
                if (optMetaNow && optMetaNow.knownIds && optMetaNow.knownIds.has(id)) return;
              }
              if (id && (tabsStore.activeSessionId !== id || globalThis.__dshMainRetainedSessionId !== id || tabsStore.optimisticActiveId !== void 0)) {
                var gStoreNow = globalThis.__dshGroupHubStore;
                var boundRoomNow = gStoreNow && typeof gStoreNow.getRoomForSession === "function" ? gStoreNow.getRoomForSession(id) : null;
                var orderKeyNow = boundRoomNow ? ("__room__:" + boundRoomNow) : id;
                if (tabsStore.closedIds.has(orderKeyNow) || tabsStore.closedIds.has(id)) return;
                if (!tabsStore.order.includes(orderKeyNow)) tabsStore.order.push(orderKeyNow);
                tabsStore.optimisticActiveId = void 0;
                tabsStore.activeSessionId = id;
                globalThis.__dshActiveSessionId = id;
                globalThis.__dshMainRetainedSessionId = id;
                tabsStore.emit(true);
              }
            } catch (_e2) {}
          };
          var sel = host.uiWorkspace && host.uiWorkspace.selection;
          if (sel && typeof sel.subscribe === "function" && !tabsStore.__selectionBound) {
            tabsStore.__selectionBound = true;
            syncActiveSession();
            sel.subscribe(function () {
              syncActiveSession();
            });
          }
          var sessList = host.uiWorkspace && host.uiWorkspace.sessions && host.uiWorkspace.sessions.list;
          if (sessList && typeof sessList.subscribe === "function" && !tabsStore.__sessListBound) {
            tabsStore.__sessListBound = true;
            sessList.subscribe(function () {
              tabsStore.emit();
            });
          }
          var wsList = host.uiWorkspace && host.uiWorkspace.workspaces && host.uiWorkspace.workspaces.list;
          if (wsList && typeof wsList.subscribe === "function" && !tabsStore.__wsListBound) {
            tabsStore.__wsListBound = true;
            wsList.subscribe(function () {
              tabsStore.emit();
            });
          }
          if (!tabsStore.__activePoll) {
            tabsStore.__activePoll = setInterval(syncActiveSession, 400);
          }
        } catch (e) {
          harnessLog("tabs-active-sync", e);
        }
      });
    } catch (e) {
      harnessLog("service-inject", e);
    }
    mountTabsBar(ctx);
  },
});
