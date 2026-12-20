// 协同群组插件（客户端片段）：侧栏群组分区、群组 Hub 面板、群房间条、侧栏文件夹拖拽。
if (typeof getDshBrowserTabsStore !== "function") {
  // 标签栏插件被停用时的兜底 store：只保证侧栏/群房间条不抛 ReferenceError。
  var getDshBrowserTabsStore = function () {
    if (!globalThis.__dshBrowserTabsStore) {
      globalThis.__dshBrowserTabsStore = { order: [], closedIds: new Set(), optimisticTabs: new Map(), customTitles: new Map(), activeSessionId: "", optimisticActiveId: void 0, seq: 0, emit: function () {}, setCustomTitle: function () {}, resolveOptimisticTab: function () {} };
    }
    return globalThis.__dshBrowserTabsStore;
  };
}
/*__BLOCK_GROUPS__*/

/*__BLOCK_HUB__*/

/*__BLOCK_GROUP_BAR__*/

// ---------------------------------------------------------------------------
// Group hub panel via the official main slot.
// ---------------------------------------------------------------------------
function registerGroupHubPanel(ctx) {
  if (typeof ctx.slots.inject !== "function") return;
  ctx.slots.inject("main", function () {
    // This key is also registered by patchScheduleGroupHubClient() in
    // src/utils/dsh-client-patches.ts, which injects the same entry into
    // dsh-client-ui-schedule at priority 0. A keyed slot rejects two entries
    // sharing (key, priority) and that throw fails the whole page-plugin sync
    // ("本页面的插件未能完成同步"). Register ours one notch lower so it
    // shadows the patched entry instead of colliding; the lowest priority renders.
    return ctx.slots.register(
      {
        name: "main",
        key: "dsh-group-hub",
        priority: -1,
        inject: function () { return {}; },
      },
      DshMultiAgentGroupHub,
    );
  });
}

// ---------------------------------------------------------------------------
// Conversation insets: group room bar (above the scroll body) — the rc.1
// mount point inside ConversationContent.
// ---------------------------------------------------------------------------
function useActiveSessionId() {
  var uw = svc.uiWorkspace || {};
  var sel = uw.selection;
  var subscribe = function (cb) {
    try { if (sel && typeof sel.subscribe === "function") return sel.subscribe(cb); } catch (_e) {}
    return function () {};
  };
  var getSnapshot = function () {
    try {
      var s = sel && sel.getSnapshot();
      return (s && s.sessionId) || "";
    } catch (_e) { return ""; }
  };
  return (0, react.useSyncExternalStore)(subscribe, getSnapshot, getSnapshot);
}

function GroupRoomBarHost() {
  var sessionId = useActiveSessionId();
  // A session switch remounts the conversation scroll body and animates the
  // stage: ask the inset geometry sync for a short settling burst (it no
  // longer polls every frame).
  react.useEffect(function () {
    if (typeof globalThis.__dshRequestInsetSync === 'function') globalThis.__dshRequestInsetSync(700);
  }, [sessionId]);
  // NOTE: no store subscriptions here on purpose — DshGroupRoomNativeBar
  // subscribes to the group-hub store itself, and a full bar re-render per
  // tab/hub emit (values were voided anyway) was pure jank on session switch.
  return react.createElement(DshGroupRoomNativeBar, { sessionId: sessionId || void 0 });
}

function mountConversationInsets(ctx) {
  // Overlay strategy: the hosts live on <body> (never inside the React tree —
  // foreign DOM nodes in React-managed containers crash reconciliation on
  // session switches). Their geometry is pinned to the conversation scroll body
  // event-driven: ResizeObserver on the scroll body and the bar, a style
  // observer on the scroll body, a settling burst requested by the session
  // hook (GroupRoomBarHost) after a switch, and a 1.5s safety-net tick. (The
  // former unconditional rAF loop was the app's only always-on frame callback:
  // it kept the compositor committing 60x/s at idle and forced a layout every
  // frame while streaming.)
  var barHost = document.createElement('div');
  barHost.setAttribute('data-dsh-harness-portal', 'group-room-bar');
  var started = false;

  function ensureStarted() {
    if (started || typeof document === 'undefined' || !document.body) return;
    started = true;
    document.body.appendChild(barHost);
    var barRoot = react_dom.createRoot(barHost);
    if (globalThis.__dshGlueRuntime) {
      globalThis.__dshGlueRuntime.portals['group-room-bar'] = { dispose: function () { try { barRoot.unmount(); } catch (_e) {} } };
    }
    var renderHosts = function () {
      barRoot.render(
        react.createElement(HarnessErrorBoundary, { name: 'group-room-bar' }, react.createElement(GroupRoomBarHost)),
      );
    };
    renderHosts();
    var lastL = -1, lastW = -1, lastT = -1, lastVisible = false, lastSb = null;
    barHost.style.position = 'fixed';
    barHost.style.zIndex = '15';
    barHost.style.pointerEvents = 'none';
    barHost.style.visibility = 'hidden';
    var sync = function () {
      try {
        var sb = document.querySelector('[data-conversation-scroll], [class*="wSkVaW_scrollBody"]');
        if (lastSb && lastSb !== sb) {
          if (lastSb.style && lastSb.style.paddingTop) lastSb.style.paddingTop = '';
          lastSb = null;
        }
        if (sb) {
          if (observedSb !== sb) {
            if (ro && observedSb) ro.unobserve(observedSb);
            if (styleObs) styleObs.disconnect();
            observedSb = sb;
            if (ro) ro.observe(sb);
            if (styleObs) styleObs.observe(sb, { attributes: true, attributeFilter: ['style'] });
          }
          lastSb = sb;
          var r = sb.getBoundingClientRect();
          var leftInset = 16;
          var rightInset = 16;
          var topInset = 14;
          var nl = Math.round(r.left) + leftInset;
          var maxRight = Math.round(r.right) - rightInset;
          var nt = Math.round(r.top) + topInset;
          var nw = Math.max(240, maxRight - nl);
          if (!lastVisible) {
            barHost.style.display = 'block';
            lastVisible = true;
          }
          if (nl !== lastL || nw !== lastW || nt !== lastT) {
            lastL = nl;
            lastW = nw;
            lastT = nt;
            barHost.style.left = nl + 'px';
            barHost.style.width = nw + 'px';
            barHost.style.top = nt + 'px';
          }
          var barH = barHost.firstElementChild ? barHost.offsetHeight : 0;
          barHost.style.visibility = barH > 0 ? 'visible' : 'hidden';
          barHost.style.pointerEvents = 'none';
          if (sb.style.paddingTop) sb.style.paddingTop = '';
        } else if (lastVisible) {
          barHost.style.display = 'none';
          barHost.style.visibility = 'hidden';
          barHost.style.pointerEvents = 'none';
          lastVisible = false;
        }
      } catch (_e) {}
    }
    var rafId = 0;
    var settleUntil = 0;
    var observedSb = null;
    var ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(function () { scheduleSync(); }) : null;
    var barObs = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(function () { scheduleSync(); }) : null;
    var styleObs = typeof MutationObserver !== 'undefined' ? new MutationObserver(function () { scheduleSync(); }) : null;
    if (ro) glueRuntimeRegister('observers', ro);
    if (barObs) glueRuntimeRegister('observers', barObs);
    if (styleObs) glueRuntimeRegister('observers', styleObs);
    if (barObs) barObs.observe(barHost);
    function scheduleSync() {
      if (rafId) return;
      rafId = requestAnimationFrame(function () {
        rafId = 0;
        sync();
        if (performance.now() < settleUntil) scheduleSync();
      });
    }
    function settle(ms) {
      settleUntil = Math.max(settleUntil, performance.now() + (ms || 0));
      scheduleSync();
    }
    globalThis.__dshRequestInsetSync = settle;
    window.addEventListener('resize', function () { settle(250); });
    glueRuntimeRegister('intervals', setInterval(scheduleSync, 1500));
    settle(900);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', ensureStarted);
  } else {
    ensureStarted();
  }
}

function mountSidebarFolderDrag() {
  if (typeof document === "undefined" || globalThis.__dshSidebarFolderDragMounted) return;
  globalThis.__dshSidebarFolderDragMounted = true;
  var STORAGE_KEY = "dsh_workspace_subfolder_order_v1";
  var FLEX_GAP = 4;
  var HYSTERESIS = 4;

  // The saved order only changes through saveOrder() below, so parse it once.
  var savedOrderCache = null;
  var loadSavedOrder = function () {
    if (savedOrderCache) return savedOrderCache;
    try {
      var raw = globalThis.localStorage && globalThis.localStorage.getItem(STORAGE_KEY);
      if (!raw) return [];
      var parsed = JSON.parse(raw);
      savedOrderCache = Array.isArray(parsed) ? parsed.filter(function (k) { return typeof k === "string" && k.length > 0; }) : [];
      return savedOrderCache;
    } catch (_e) {
      return [];
    }
  };

  var saveOrder = function (order) {
    savedOrderCache = order.slice();
    try {
      if (globalThis.localStorage) {
        globalThis.localStorage.setItem(STORAGE_KEY, JSON.stringify(order));
      }
    } catch (_e) {}
  };

  var resolveSectionKey = function (section, seen) {
    var existing = section.getAttribute("data-dsh-folder-key");
    if (existing) {
      seen[existing] = (seen[existing] || 0) + 1;
      return existing;
    }
    var headerRow = section.querySelector(".YDXeBa_projectRow");
    var rowKey = headerRow && headerRow.getAttribute("data-row-key");
    var baseKey = "";
    if (rowKey && rowKey.indexOf("workspace:") === 0) {
      baseKey = rowKey;
    } else {
      var labelEl = section.querySelector(".YDXeBa_projectLabel") || headerRow;
      var rawTitle = ((labelEl && labelEl.textContent) || "workspace").trim().replace(/\s+/g, " ");
      baseKey = "ws:" + (rawTitle || "default");
    }
    var count = seen[baseKey] || 0;
    seen[baseKey] = count + 1;
    var key = count === 0 ? baseKey : (baseKey + "#" + count);
    section.setAttribute("data-dsh-folder-key", key);
    return key;
  };

  var disableNativeHeaderDrag = function (section) {
    var headerRow = section.querySelector(".YDXeBa_projectRow");
    if (headerRow && headerRow.getAttribute("draggable") !== "false") {
      headerRow.setAttribute("draggable", "false");
    }
  };

  var syncListAreaOrder = function (listArea, explicitOrder) {
    if (!listArea || !(listArea instanceof HTMLElement)) return [];
    var sections = Array.from(listArea.querySelectorAll(".bhn1Oq_groupSection"));
    if (sections.length === 0) return [];
    var seen = {};
    var keyToSection = new Map();
    var currentKeys = [];
    for (var i = 0; i < sections.length; i++) {
      disableNativeHeaderDrag(sections[i]);
      var k = resolveSectionKey(sections[i], seen);
      keyToSection.set(k, sections[i]);
      currentKeys.push(k);
    }
    var baseOrder = Array.isArray(explicitOrder) ? explicitOrder : loadSavedOrder();
    var merged = [];
    for (var j = 0; j < baseOrder.length; j++) {
      var bk = baseOrder[j];
      if (keyToSection.has(bk) && merged.indexOf(bk) === -1) merged.push(bk);
    }
    for (var m = 0; m < currentKeys.length; m++) {
      if (merged.indexOf(currentKeys[m]) === -1) merged.push(currentKeys[m]);
    }
    for (var idx = 0; idx < merged.length; idx++) {
      var sec = keyToSection.get(merged[idx]);
      if (sec) {
        var desired = String(idx);
        if (sec.style.order !== desired) sec.style.order = desired;
      }
    }
    return merged;
  };

  var clearSettleTimer = function (section) {
    if (section.__dshSettleTimer) {
      clearTimeout(section.__dshSettleTimer);
      section.__dshSettleTimer = 0;
    }
    section.removeAttribute("data-dsh-folder-settling");
  };

  var animateSiblingFlip = function (listArea, orderedNodes, draggedNode, beforeTops) {
    var movedNodes = [];
    for (var i = 0; i < orderedNodes.length; i++) {
      var node = orderedNodes[i].node;
      if (node === draggedNode) continue;
      var prevTop = beforeTops.get(node);
      if (typeof prevTop !== "number") continue;
      // Clear any prior FLIP transform so we measure true new layout top
      if (node.__dshFlipTimer) {
        clearTimeout(node.__dshFlipTimer);
        node.__dshFlipTimer = 0;
      }
      node.style.transition = "none";
      node.style.transform = "";
      var nextTop = node.getBoundingClientRect().top;
      var delta = prevTop - nextTop;
      if (Math.abs(delta) > 0.5) {
        node.style.transform = "translate3d(0," + Math.round(delta) + "px,0)";
        movedNodes.push(node);
      }
    }
    if (movedNodes.length > 0) {
      void listArea.offsetHeight;
      requestAnimationFrame(function () {
        for (var j = 0; j < movedNodes.length; j++) {
          var n = movedNodes[j];
          n.style.transition = "transform 220ms cubic-bezier(0.22, 1, 0.36, 1)";
          n.style.transform = "translate3d(0,0px,0)";
          (function (el) {
            el.__dshFlipTimer = setTimeout(function () {
              el.__dshFlipTimer = 0;
              el.style.transition = "";
              el.style.transform = "";
            }, 240);
          })(n);
        }
      });
    }
  };

  var bindListArea = function (listArea) {
    if (!listArea || !(listArea instanceof HTMLElement)) return;
    syncListAreaOrder(listArea);
    if (listArea.__dshFolderDragBound) return;
    listArea.__dshFolderDragBound = true;
    // Re-apply the saved order when this list's own children change; the
    // document-wide observer below only discovers list areas (it used to re-run
    // this for every frame with any DOM mutation, e.g. per keystroke).
    var orderObs = new MutationObserver(function () {
      if (listArea.__dshOrderRaf) return;
      listArea.__dshOrderRaf = requestAnimationFrame(function () {
        listArea.__dshOrderRaf = 0;
        if (listArea.isConnected) syncListAreaOrder(listArea);
      });
    });
    glueRuntimeRegister('observers', orderObs);
    orderObs.observe(listArea, { childList: true, subtree: true });

    // Capture-phase dragstart suppression so native HTML5 DnD never hijacks Default workspace headers
    listArea.addEventListener("dragstart", function (e) {
      var t = e.target;
      if (t instanceof HTMLElement && t.closest(".bhn1Oq_groupSection .YDXeBa_projectRow")) {
        e.preventDefault();
        e.stopPropagation();
      }
    }, true);

    listArea.addEventListener("pointerdown", function (e) {
      if (e.button !== 0) return;
      var target = e.target;
      if (!(target instanceof HTMLElement)) return;
      var headerRow = target.closest(".YDXeBa_projectRow");
      if (!headerRow || !listArea.contains(headerRow)) return;
      var section = headerRow.closest(".bhn1Oq_groupSection");
      if (!section || !listArea.contains(section)) return;
      var interactive = target.closest("button, input, textarea, a, [data-no-folder-drag]");
      if (interactive && interactive !== headerRow) return;

      disableNativeHeaderDrag(section);
      clearSettleTimer(section);

      var folderOrder = syncListAreaOrder(listArea);
      var folderKey = section.getAttribute("data-dsh-folder-key");
      if (!folderKey || folderOrder.length < 2) return;

      var startY = e.clientY;
      var lastY = e.clientY;
      var currentDy = 0;
      var moved = false;
      var pointerId = e.pointerId;
      var autoScrollRaf = 0;
      var latestClientY = e.clientY;

      var getOrderedSections = function () {
        var all = Array.from(listArea.querySelectorAll(".bhn1Oq_groupSection"));
        var byKey = new Map();
        for (var i = 0; i < all.length; i++) {
          var k = all[i].getAttribute("data-dsh-folder-key");
          if (k) byKey.set(k, all[i]);
        }
        var out = [];
        for (var j = 0; j < folderOrder.length; j++) {
          var node = byKey.get(folderOrder[j]);
          if (node) out.push({ key: folderOrder[j], node: node, height: node.offsetHeight });
        }
        return out;
      };

      var computeSlotTops = function (ordered) {
        var listRect = listArea.getBoundingClientRect();
        var baseTop = listRect.top - listArea.scrollTop;
        var tops = [];
        var y = baseTop;
        for (var i = 0; i < ordered.length; i++) {
          tops.push(y);
          y += ordered[i].height + FLEX_GAP;
        }
        return { listRect: listRect, tops: tops, totalBottom: y - FLEX_GAP };
      };

      var applyDragPosition = function (clientY, dirY) {
        var ordered = getOrderedSections();
        var curIdx = ordered.findIndex(function (item) { return item.key === folderKey; });
        if (curIdx === -1) return;
        var geom = computeSlotTops(ordered);
        var slotTop = geom.tops[curIdx];
        var draggedHeight = ordered[curIdx].height;
        var rawDy = clientY - startY;

        // Clamp within container bounds when no scroll overflow exists so no phantom scrollbar bounces in
        var canScroll = listArea.scrollHeight > listArea.clientHeight + 2;
        var minDy = (canScroll ? geom.tops[0] : geom.listRect.top) - slotTop - 6;
        var maxDy = (canScroll ? geom.totalBottom : Math.max(geom.listRect.bottom, geom.totalBottom)) - (slotTop + draggedHeight) + 6;
        currentDy = Math.max(minDy, Math.min(maxDy, rawDy));

        var visualTop = slotTop + currentDy;
        var visualBottom = visualTop + draggedHeight;

        if (ordered.length > 1 && dirY !== 0) {
          var targetIdx = curIdx;
          var anchorShift = 0;
          if (dirY > 0) {
            var scanDown = curIdx;
            var runningTop = slotTop;
            while (scanDown < ordered.length - 1) {
              var nextItem = ordered[scanDown + 1];
              var nextSlotTop = runningTop + draggedHeight + FLEX_GAP;
              var nextMid = nextSlotTop + nextItem.height / 2;
              if (visualBottom > nextMid + HYSTERESIS) {
                var shiftDown = nextItem.height + FLEX_GAP;
                runningTop += shiftDown;
                anchorShift += shiftDown;
                scanDown += 1;
                targetIdx = scanDown;
              } else {
                break;
              }
            }
          } else if (dirY < 0) {
            var scanUp = curIdx;
            var runningTopUp = slotTop;
            while (scanUp > 0) {
              var prevItem = ordered[scanUp - 1];
              var prevSlotTop = runningTopUp - FLEX_GAP - prevItem.height;
              var prevMid = prevSlotTop + prevItem.height / 2;
              if (visualTop < prevMid - HYSTERESIS) {
                var shiftUp = -(prevItem.height + FLEX_GAP);
                runningTopUp += shiftUp;
                anchorShift += shiftUp;
                scanUp -= 1;
                targetIdx = scanUp;
              } else {
                break;
              }
            }
          }

          if (targetIdx !== curIdx) {
            var beforeTops = new Map();
            for (var s = 0; s < ordered.length; s++) {
              if (ordered[s].node !== section) {
                beforeTops.set(ordered[s].node, ordered[s].node.getBoundingClientRect().top);
              }
            }
            var nextKeys = ordered.map(function (item) { return item.key; });
            var movedKey = nextKeys.splice(curIdx, 1)[0];
            nextKeys.splice(targetIdx, 0, movedKey);
            folderOrder = syncListAreaOrder(listArea, nextKeys);
            saveOrder(folderOrder);
            startY += anchorShift;
            currentDy = clientY - startY;
            var updatedOrdered = getOrderedSections();
            animateSiblingFlip(listArea, updatedOrdered, section, beforeTops);
          }
        }

        section.style.transform = "translate3d(0," + Math.round(currentDy) + "px,0)";
      };

      var stopAutoScroll = function () {
        if (autoScrollRaf) {
          cancelAnimationFrame(autoScrollRaf);
          autoScrollRaf = 0;
        }
      };

      var tickAutoScroll = function () {
        autoScrollRaf = 0;
        if (!moved) return;
        if (listArea.scrollHeight <= listArea.clientHeight + 2) return;
        var rect = listArea.getBoundingClientRect();
        var edge = 28;
        var delta = 0;
        if (latestClientY < rect.top + edge && listArea.scrollTop > 0) {
          delta = -Math.max(2, Math.round(((rect.top + edge - latestClientY) / edge) * 9));
        } else if (latestClientY > rect.bottom - edge && listArea.scrollTop < listArea.scrollHeight - listArea.clientHeight) {
          delta = Math.max(2, Math.round(((latestClientY - (rect.bottom - edge)) / edge) * 9));
        }
        if (delta !== 0) {
          var prevScroll = listArea.scrollTop;
          listArea.scrollTop += delta;
          var actualDelta = listArea.scrollTop - prevScroll;
          if (actualDelta !== 0) {
            startY -= actualDelta;
            applyDragPosition(latestClientY, actualDelta > 0 ? 1 : -1);
            autoScrollRaf = requestAnimationFrame(tickAutoScroll);
          }
        }
      };

      var onPointerMove = function (moveEvent) {
        latestClientY = moveEvent.clientY;
        var rawDy = moveEvent.clientY - startY;
        var dirY = moveEvent.clientY - lastY;
        lastY = moveEvent.clientY;
        if (!moved && Math.abs(rawDy) < 5) return;
        if (!moved) {
          moved = true;
          document.body.setAttribute("data-dsh-folder-drag-active", "true");
          section.setAttribute("data-dsh-folder-dragging", "true");
          section.style.transition = "none";
          try { headerRow.setPointerCapture(pointerId); } catch (_e) {}
        }
        applyDragPosition(moveEvent.clientY, dirY);
        if (!autoScrollRaf && listArea.scrollHeight > listArea.clientHeight + 2) {
          var lr = listArea.getBoundingClientRect();
          if (latestClientY < lr.top + 28 || latestClientY > lr.bottom - 28) {
            autoScrollRaf = requestAnimationFrame(tickAutoScroll);
          }
        }
      };

      var finishPointer = function () {
        stopAutoScroll();
        window.removeEventListener("pointermove", onPointerMove);
        window.removeEventListener("pointerup", finishPointer);
        window.removeEventListener("pointercancel", finishPointer);
        window.removeEventListener("blur", finishPointer);
        document.body.removeAttribute("data-dsh-folder-drag-active");
        try {
          if (headerRow.hasPointerCapture && headerRow.hasPointerCapture(pointerId)) {
            headerRow.releasePointerCapture(pointerId);
          }
        } catch (_e) {}
        if (moved) {
          section.removeAttribute("data-dsh-folder-dragging");
          section.setAttribute("data-dsh-folder-settling", "true");
          section.style.transition = "transform 200ms cubic-bezier(0.22, 1, 0.36, 1), box-shadow 200ms ease, background-color 200ms ease";
          section.style.transform = "translate3d(0,0px,0)";
          section.__dshSettleTimer = setTimeout(function () {
            section.__dshSettleTimer = 0;
            section.removeAttribute("data-dsh-folder-settling");
            section.style.transform = "";
            section.style.transition = "";
          }, 215);
          var blockClick = function (clickEvent) {
            clickEvent.preventDefault();
            clickEvent.stopPropagation();
            window.removeEventListener("click", blockClick, true);
          };
          window.addEventListener("click", blockClick, true);
          setTimeout(function () {
            window.removeEventListener("click", blockClick, true);
          }, 120);
        }
      };

      window.addEventListener("pointermove", onPointerMove);
      window.addEventListener("pointerup", finishPointer);
      window.addEventListener("pointercancel", finishPointer);
      window.addEventListener("blur", finishPointer);
    });
  };

  var scanRaf = 0;
  var bindAllPending = false;
  var scheduleScan = function (bindAll) {
    bindAllPending = bindAllPending || !!bindAll;
    if (scanRaf) return;
    scanRaf = requestAnimationFrame(function () {
      scanRaf = 0;
      var bindEvery = bindAllPending;
      bindAllPending = false;
      var lists = document.querySelectorAll(".bhn1Oq_listArea");
      for (var i = 0; i < lists.length; i++) {
        // Bound lists re-sync themselves through their own childList observer.
        if (bindEvery || !lists[i].__dshFolderDragBound) bindListArea(lists[i]);
      }
    });
  };

  var start = function () {
    scheduleScan(true);
    var observer = new MutationObserver(function () { scheduleScan(false); });
    glueRuntimeRegister('observers', observer);
    if (document.body) {
      observer.observe(document.body, { childList: true, subtree: true });
    }
  };

  if (document.body) start();
  else document.addEventListener("DOMContentLoaded", start);
}

registerHarnessFeature({
  id: "group-hub-panel",
  flag: "hub",
  defaultEnabled: true,
  mount: function (ctx) { registerGroupHubPanel(ctx); },
});
registerHarnessFeature({
  id: "group-room-bar",
  flag: "insets",
  defaultEnabled: true,
  mount: function (ctx) { mountConversationInsets(ctx); },
});
registerHarnessFeature({
  id: "sidebar-groups",
  flag: "sidebar",
  defaultEnabled: true,
  mount: function () { mountSidebarFolderDrag(); },
});
