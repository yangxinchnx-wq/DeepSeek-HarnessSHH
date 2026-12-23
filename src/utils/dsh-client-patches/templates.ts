// 浏览器任务标签栏的 CSS 与组件模板。由 dsh-upstream-sync.ts 的
// buildHarnessClientPlugin 按文本抽取（BROWSER_TAB_CSS_APPEND / BROWSER_TASK_TABS_COMPONENT），
// 两者必须保持相邻且 BROWSER_TAB_CSS_APPEND 以 ";" 结尾 + 空行 + const BROWSER_TASK_TABS_COMPONENT。

export const BROWSER_TAB_CSS_APPEND =
  '.wSkVaW_header{box-sizing:border-box;align-items:center;background:var(--dsw-alias-bg-layer-1, var(--dsw-alias-bg-base))}' +
  '.wSkVaW_headerBlank{border-bottom:.5px solid var(--dsw-alias-border-l3)!important;box-sizing:border-box}' +
  // The title row keeps the upstream geometry (min-height:30px, container query);
  // the tab strip lives in its own app-level bar now, so no 34px/172px hacks.
  '.wSkVaW_browserTabsBar{display:flex;align-items:center;gap:6px;min-width:0;flex:1;height:34px;overflow-x:hidden;scrollbar-width:none;padding:0;-webkit-app-region:drag;position:relative;scroll-behavior:auto}' +
  '.wSkVaW_browserTabsBar[data-overflow=true]{overflow-x:auto}' +
  '.wSkVaW_browserTabsBar::-webkit-scrollbar{display:none}' +
  '.wSkVaW_browserTab{display:inline-flex;align-items:center;gap:8px;height:34px;width:168px;min-width:168px;max-width:168px;flex:0 0 168px;padding:0 8px 0 10px;border-radius:9999px;border:1px solid var(--dsw-alias-border-l3, rgba(128,128,128,.16));background:color-mix(in srgb, var(--dsw-alias-bg-base) 55%, transparent);color:var(--dsw-alias-label-secondary);font-size:13px;line-height:18px;cursor:pointer;user-select:none;transition:background-color .22s cubic-bezier(.22,1,.36,1),border-color .22s cubic-bezier(.22,1,.36,1),color .18s ease,box-shadow .24s cubic-bezier(.22,1,.36,1),transform .18s cubic-bezier(.22,1,.36,1);position:relative;box-sizing:border-box;touch-action:none}' +
  // 新标签入场过渡（2026-12-17）：柔和淡入 + 轻微左移，替代生硬的瞬间弹出。
  '.wSkVaW_browserTab{animation:dshTabIn .22s cubic-bezier(.22,1,.36,1) both}' +
  '@keyframes dshTabIn{from{opacity:0;transform:translateX(-8px) scale(.97)}to{opacity:1;transform:none}}' +
  '.wSkVaW_browserTab:hover{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}' +
  '.wSkVaW_browserTabActive{background:var(--dsw-specific-bubble-highlight, #FFFFFF);border-color:var(--dsw-alias-state-business-primary, #FF6A2B);border-width:1px;color:var(--dsw-alias-label-primary, #1F2329);font-weight:600;box-shadow:inset 0 0 0 .5px var(--dsw-alias-state-business-primary, #FF6A2B),0 2px 6px var(--dsw-alias-state-business-tertiary, rgba(255,106,43,.12))}' +
  '.wSkVaW_browserTabDragging{z-index:10;cursor:grabbing!important;box-shadow:0 4px 12px rgba(0,0,0,.16)!important;transition:none!important;animation:none!important;background:var(--dsw-alias-bg-base)!important}' +
  '.wSkVaW_browserTabIcon{width:14px;height:14px;flex:none;color:var(--dsw-alias-label-tertiary);display:inline-flex;align-items:center;justify-content:center;pointer-events:none;transition:color .2s ease}' +
  '.wSkVaW_browserTabActive .wSkVaW_browserTabIcon{color:var(--dsw-alias-state-business-primary, #FF6A2B)}' +
  '.wSkVaW_browserTabTitle{display:inline-flex;align-items:baseline;flex:1;min-width:0;overflow:hidden;white-space:nowrap;text-align:left}' +
  '.wSkVaW_browserTabRenameInput{flex:1;min-width:0;width:100%;height:22px;padding:0 5px;margin:0;border-radius:4px;border:1px solid var(--dsw-alias-state-business-primary, #4d6bfe);background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);font-size:13px;line-height:20px;font-family:inherit;outline:none;box-sizing:border-box}' +
  '.wSkVaW_browserTabWs{font-size:11px;line-height:14px;padding:1px 5px;border-radius:4px;background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-tertiary);max-width:64px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;flex:none;pointer-events:none}' +
  '.wSkVaW_browserTabClose{width:18px;height:18px;border-radius:4px;border:none;background:transparent;color:var(--dsw-alias-label-tertiary);display:inline-flex;align-items:center;justify-content:center;padding:0;cursor:pointer;flex:none;opacity:.65;transition:opacity .12s ease,background .12s ease,color .12s ease}' +
  '.wSkVaW_browserTab:hover .wSkVaW_browserTabClose,.wSkVaW_browserTabActive .wSkVaW_browserTabClose{opacity:1}' +
  '.wSkVaW_browserTabClose:hover{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}' +
  '.wSkVaW_browserTabAdd{width:30px;height:30px;border-radius:9999px;border:1px dashed var(--dsw-alias-border-l2, rgba(128,128,128,.25));background:var(--dsw-alias-bg-layer-1, var(--dsw-alias-bg-base));color:var(--dsw-alias-label-secondary);display:inline-flex;align-items:center;justify-content:center;padding:0;cursor:pointer;flex:0 0 30px;position:sticky;right:0;z-index:4;box-shadow:-6px 0 8px -4px var(--dsw-alias-bg-layer-1, var(--dsw-alias-bg-base));transition:background .14s ease,color .14s ease,border-color .14s ease}' +
  '.wSkVaW_browserTabAdd:hover{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary);border-style:solid;border-color:var(--dsw-alias-border-l2)}' +
  // Desktop shell drag regions: elements flagged data-window-drag become the frameless
  // window's title bar strip (inert in normal browsers). Interactive children opt out.
  '[data-window-drag="true"]{-webkit-app-region:drag}' +
  '[data-window-drag="true"] button,[data-window-drag="true"] input,[data-window-drag="true"] [role="button"],[data-window-drag="true"] [role="combobox"],[data-window-drag="true"] [role="textbox"],[data-window-drag="true"] [data-dsh-harness-portal]:not([data-dsh-harness-portal="tabs-bar"]){-webkit-app-region:no-drag}' +
  // The tabs strip is part of the title-bar drag surface (browser-tab-strip
  // behaviour): grabbing the empty bar area drags the frameless window. The
  // strip portal opts back in explicitly so the generic portal exclusion above
  // cannot re-kill it, while every interactive child stays no-drag so tabs,
  // the add button, close buttons and the rename input keep working.
  '[data-dsh-harness-portal="tabs-bar"]{-webkit-app-region:drag}' +
  '.wSkVaW_browserTab,.wSkVaW_browserTabAdd,.wSkVaW_browserTabClose{-webkit-app-region:no-drag}' +
  // Session switches remount the workspace root; a toggling scrollbar shifts
  // the layout horizontally ("global jitter"). Reserve the gutter instead.
  '.wSkVaW_scrollBody{scrollbar-gutter:stable!important}' +
  // Upstream alignment: view pills (对话/轨迹/更多) keep their native header
  // row-2 position — no vertical nudge, no header height override.
  // Prevent ghost placeholder spacing in the left sidebar when all sessions in
  // Default workspace are closed/archived while sidebar-groups is mounted, and
  // unify all workspace subfolders into a single vertically reorderable flex column.
  '.bhn1Oq_listArea:has([data-dsh-harness-portal="sidebar-groups"]){display:flex!important;flex-direction:column!important;overflow-y:auto!important;gap:4px!important;padding-bottom:6px!important}' +
  '.bhn1Oq_listArea:has([data-dsh-harness-portal="sidebar-groups"]) .bhn1Oq_treeBody,.bhn1Oq_listArea:has([data-dsh-harness-portal="sidebar-groups"]) .bhn1Oq_list,.bhn1Oq_listArea:has([data-dsh-harness-portal="sidebar-groups"]) > [data-dsh-harness-portal="sidebar-groups"]{display:contents!important}' +
  '.bhn1Oq_listArea:has([data-dsh-harness-portal="sidebar-groups"]) .bhn1Oq_groupSection{flex:0 0 auto!important;margin-top:0!important;border-radius:10px;will-change:transform}' +
  '.bhn1Oq_listArea:has([data-dsh-harness-portal="sidebar-groups"]) .bhn1Oq_groupSection .YDXeBa_projectRow{cursor:grab!important;user-select:none!important;-webkit-user-select:none!important;touch-action:none!important}' +
  '.bhn1Oq_listArea:has([data-dsh-harness-portal="sidebar-groups"]) .bhn1Oq_groupSection[data-dsh-folder-dragging="true"]{position:relative!important;z-index:40!important;border-radius:10px!important;background:var(--dsw-alias-bg-layer-2,rgba(255,255,255,0.88))!important;box-shadow:0 12px 28px -6px rgba(0,0,0,0.22),0 0 0 1px rgba(128,128,128,0.18)!important;backdrop-filter:blur(10px)!important;-webkit-backdrop-filter:blur(10px)!important}' +
  '.bhn1Oq_listArea:has([data-dsh-harness-portal="sidebar-groups"]) .bhn1Oq_groupSection[data-dsh-folder-settling="true"]{position:relative!important;z-index:35!important;border-radius:10px!important;transition:transform 200ms cubic-bezier(0.22,1,0.36,1),box-shadow 200ms ease,background-color 200ms ease!important}' +
  'body[data-dsh-folder-drag-active="true"],body[data-dsh-folder-drag-active="true"] *{cursor:grabbing!important;user-select:none!important;-webkit-user-select:none!important}' +
  'body[data-dsh-folder-drag-active="true"] [data-dsh-tip-popover]{display:none!important;opacity:0!important}' +
  '[data-testid^="workspace-group-room-"]{touch-action:none;user-select:none;-webkit-user-select:none;will-change:transform;cursor:grab}' +
  '[data-testid^="workspace-group-room-"][data-dsh-room-dragging="true"]{position:relative!important;z-index:35!important;border-radius:8px!important;background:var(--dsw-alias-bg-layer-2,rgba(255,255,255,0.9))!important;box-shadow:0 8px 20px -4px rgba(0,0,0,0.22),0 0 0 1px rgba(128,128,128,0.16)!important;cursor:grabbing!important}' +
  '[data-testid^="workspace-group-room-"][data-dsh-room-settling="true"]{position:relative!important;z-index:30!important;transition:transform 180ms cubic-bezier(0.22,1,0.36,1),box-shadow 180ms ease!important}' +
  '[data-testid^="workspace-group-room-"] .dsh-sidebar-group-actions{display:none!important;align-items:center;gap:2px;margin-left:auto;flex:none}' +
  '[data-testid^="workspace-group-room-"]:hover .dsh-sidebar-group-actions,[data-testid^="workspace-group-room-"]:focus-within .dsh-sidebar-group-actions{display:inline-flex!important}' +
  '[data-testid^="workspace-group-room-"]:hover .dsh-sidebar-group-stats,[data-testid^="workspace-group-room-"]:focus-within .dsh-sidebar-group-stats{display:none!important}' +
  '.bhn1Oq_list:not(:has(.YDXeBa_sessionRow)) + [class*="_exits_"],.bhn1Oq_groupSection:not(:has(.YDXeBa_sessionRow)) [class*="_exits_"],.bhn1Oq_groupSection:not(:has(.YDXeBa_sessionRow)) > :empty{display:none!important;height:0!important;margin:0!important;padding:0!important}' +
  '.bhn1Oq_listArea:has([data-testid^="workspace-group-room-"]) .bhn1Oq_emptyState{display:none!important;height:0!important;margin:0!important;padding:0!important}' +
  '.bhn1Oq_listArea:has([data-testid^="workspace-group-room-"]) .bhn1Oq_treeBody:has(.bhn1Oq_emptyState){display:none!important;height:0!important}' +
  // Upstream alignment: the session-panel end column is a native dsh feature, so the
  // --dsh-chat-end-inset* variables are left untouched (the fork used to force them
  // to 0, which widened/shifted the composer away from the upstream geometry).
  // Upstream alignment: the composer keeps its native phase geometry —
  // hero phase centres the hero stack and keeps upstream's 32px bottom padding
  // (upstream: align-self:center; padding-bottom:32px). Width is intentionally NOT
  // forced: upstream sizes the hero from
  // min(calc(--dsh-composer-card-max-width + 2*--dsh-composer-side-clearance),100%)
  // (≈784px here), so the workspace / preset chips line up with the input card.
  // A previous width:100% here stretched the hero to the full body width and pushed
  // those chips ~185px to the left of the card.
  '.wSkVaW_root[data-phase="hero"] .wSkVaW_composerHero{align-self:center!important;padding-bottom:32px!important}' +
  'body:has([data-testid="dsh-group-room-native-bar"]) [data-session-panel="docked"]{top:76px!important;bottom:auto!important;height:auto!important;max-height:420px!important;overflow:auto!important;right:12px!important;border-radius:14px!important;box-shadow:0 8px 22px -8px rgba(0,0,0,0.18)!important}' +
  // Group room: the room bar is a floating overlay pinned inside the top of the stage
  // card (glue positions it at scrollBody.top + 14, height 54). It no longer reserves
  // a header row or extra body margin, so entering/leaving a room does NOT move the
  // tab strip, the stage card or the composer — only the message list gets top padding
  // (14 + 54 = 68px) so its first row does not sit under the bar.
  // In a blank group room the welcome hero replaces the chat: hide the views wrapper
  // (first child of the scroll body) but keep the composer seat in place.
  'body:has([data-testid="dsh-group-room-native-bar"]) [data-phase="hero"] .wSkVaW_scrollBody > div:first-child{display:none!important}' +
  'body:has([data-testid="dsh-group-room-native-bar"]) [data-phase="active"] .wSkVaW_scrollBody{padding-top:68px!important}' +
  // Session panel environment row: show the folder path in real order (dir + sep + name)
  // instead of "name · parent", and drop the middle-dot separator that came with it.
  '[data-session-panel-project] .xePv6W_folder{flex-wrap:nowrap!important}' +
  '[data-session-panel-project] .xePv6W_parent{flex:1 1 0!important}' +
  '[data-session-panel-project] .xePv6W_parent:before{content:none!important;padding:0!important}' +
  '[data-session-panel-project] .xePv6W_name{flex:0 0 auto!important}' +
  '[data-session-panel-project] .xePv6W_name:before{content:"\\\\";padding:0 1px;color:var(--dsw-alias-label-tertiary)}' +
  // Upstream alignment: the session-panel toggle renders inside the header's
  // utilities row like every other header action (the tab strip lives in its own
  // grid column, so the utilities row has room again). The earlier "pin it as a
  // floating pill above the composer" workaround moved the control out of the
  // original header position, so only a hover tint is kept here.
  '[data-session-panel-toggle]:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(0,0,0,0.06))!important}' +
  '[data-session-panel-toggle][aria-expanded="true"]{color:var(--dsw-alias-state-business-primary,#FF6A2B)!important}' +
// 2026-12-18（二次反馈：浅灰主题下点击会话行切换仍有黑色轮廓「一闪而过」）：
// 第一版只压了行级 outline，实测逐帧抓取 outline 全程 none 但用户仍可见闪光，
// 说明轮廓不走行的 CSS outline，而是两类残余：①上游组件可能对行/侧栏子树内其他
// 元素用 outline 或 box-shadow 画焦点环；②浅灰主题是唯一给侧栏上 backdrop-filter
// 玻璃材质的主题，行切换触发玻璃层重栅格化时会闪出黑边（合成产物，非样式规则）。
// 这里整体接管：
//   A. 侧栏列子树内任何元素任何焦点态，outline 一律清零（`html body` 前缀把特异
//      性抬过全部主题 focus 环规则；键盘可达性由选中态背景高亮承载）；
//   B. 行级 will-change:transform 让每行独立成层，玻璃重栅格化不再波及行绘制，
//      消除切换瞬间的合成闪边；行的背景高亮/悬浮态不受影响（效果保持不变）。
'html body .pI_x6G_sidebarCol :focus,html body .pI_x6G_sidebarCol :focus-visible,html body .pI_x6G_sidebarCol :focus-within,html body nav.hHd-Xa_panelList button,html body nav.hHd-Xa_panelList button:focus,html body nav.hHd-Xa_panelList button:focus-visible,html body nav.hHd-Xa_panelList button:focus-within,html body nav.hHd-Xa_panelList button:active,html body nav.hHd-Xa_panelList button[aria-current="page"],html body nav.hHd-Xa_panelList button[aria-expanded="true"],html body [data-row-key]:focus,html body [data-row-key]:focus-visible,html body [data-row-key]:focus-within,html body [data-testid^="workspace-group-room-"]:focus,html body [data-testid^="workspace-group-room-"]:focus-visible{outline:0 none transparent!important;outline-width:0!important;outline-style:none!important;outline-color:transparent!important;outline-offset:0!important}' +
'html body .YDXeBa_sessionRow,html body .YDXeBa_projectRow,html body .YDXeBa_searchResultRow,html body [data-testid^="workspace-group-room-"]{will-change:transform}';

export const BROWSER_TASK_TABS_COMPONENT = `
		// A group room with no human message is still an empty chat: let it use the same
		// welcome hero (workspace/mode chips + centred composer) as a fresh session.
		// The room's chat lives in the bound harness session: the native composer
		// posts the human turn THERE (/api/session/prompt) and the Superagent hub
		// mirror (room.messages) never learns about it. A sessionHint that already
		// has content, is running, or had a prompt attempted therefore proves the
		// room is no longer blank — a hub-only check kept group rooms stuck on the
		// welcome hero forever while the turn itself completed fine.
		if (typeof globalThis.__dshIsBlankGroupRoom !== "function") {
			globalThis.__dshIsBlankGroupRoom = function (sessionId, sessionHint) {
				try {
					if (sessionHint && (sessionHint.blank === false || sessionHint.running === true || sessionHint.promptAttempted === true)) return false;
					var g = globalThis.__dshGroupHubStore;
					if (!g || !sessionId || typeof g.getRoomForSession !== "function") return false;
					var roomId = g.getRoomForSession(sessionId);
					if (!roomId) return false;
					var room = null;
					var list = g.rooms || [];
					for (var i = 0; i < list.length; i++) {
						if (list[i] && list[i].id === roomId) { room = list[i]; break; }
					}
					if (!room) return false;
					var msgs = room.messages || [];
					for (var j = 0; j < msgs.length; j++) {
						var m = msgs[j];
						if (m && (m.senderType === "human" || m.fromUser === true)) return false;
					}
					return true;
				} catch (_e) { return false; }
			};
		}
		function getDshBrowserTabsStore() {
			if (!globalThis.__dshBrowserTabsStore) {
				const listeners = new Set();
				const store = {
					order: [],
					closedIds: new Set(),
					optimisticTabs: new Map(),
					stableKeys: new Map(),
					customTitles: new Map(),
					titleMemory: new Map(),
					optimisticActiveId: void 0,
					activeSessionId: "",
					noTabsHomeMode: false,
					homeStandbySessionId: void 0,
					awaitingStandbySession: false,
					seq: 0,
					revision: 0,
					subscribe(listener) {
						listeners.add(listener);
						return () => listeners.delete(listener);
					},
					getSnapshot() {
						return store.revision;
					},
					emit(sync = false) {
						store.revision += 1;
						const notifyAll = () => {
							for (const listener of listeners) {
								try {
									listener();
								} catch (_e) {}
							}
						};
						if (sync) {
							try {
								// react_dom is not declared in this injected scope — resolve the
								// shared flushSync helper the plugin glue exports on globalThis.
								var flushSyncFn = globalThis.__dshFlushSync;
								if (typeof flushSyncFn === "function") {
									flushSyncFn(notifyAll);
									return;
								}
							} catch (_e) {}
						}
						notifyAll();
					},
					getCustomTitle(id) {
						return store.customTitles.get(id);
					},
					setCustomTitle(id, title) {
						const trimmed = (title ?? "").trim();
						if (trimmed) store.customTitles.set(id, trimmed);
						else store.customTitles.delete(id);
						store.emit(true);
					},
					resolveOptimisticTab(realId, targetOptKey) {
						if (!realId) return;
						store.closedIds.delete(realId);
						if (store.awaitingStandbySession && store.noTabsHomeMode) {
							store.awaitingStandbySession = false;
							store.homeStandbySessionId = realId;
							store.emit();
							return;
						}
						if (store.stableKeys.has(realId)) {
							return;
						}
						if (store.optimisticTabs.size > 0) {
							const firstOptKey = (targetOptKey && store.optimisticTabs.has(targetOptKey))
								? targetOptKey
								: store.optimisticTabs.keys().next().value;
							const optMeta = firstOptKey !== void 0 ? store.optimisticTabs.get(firstOptKey) : void 0;
							if (firstOptKey !== void 0 && !optMeta?.knownIds?.has(realId)) {
								store.optimisticTabs.delete(firstOptKey);
								store.stableKeys.set(realId, firstOptKey);
								const custom = store.customTitles.get(firstOptKey);
								if (custom !== void 0) {
									store.customTitles.delete(firstOptKey);
									store.customTitles.set(realId, custom);
								}
								if (optMeta?.roomId) {
									globalThis.__dshGroupHubStore?.bindSessionToRoom?.(realId, optMeta.roomId, optMeta.title, firstOptKey);
									const roomTabId = "__room__:" + optMeta.roomId;
									store.closedIds.delete(roomTabId);
									const optIdx = store.order.indexOf(firstOptKey);
									if (optIdx !== -1) store.order.splice(optIdx, 1);
									if (!store.order.includes(roomTabId)) store.order.push(roomTabId);
								} else {
									globalThis.__dshGroupHubStore?.unbindSession?.(realId);
									const optIdx = store.order.indexOf(firstOptKey);
									if (optIdx !== -1) {
										store.order[optIdx] = realId;
										for (let i = store.order.length - 1; i >= 0; i--) {
											if (i !== optIdx && store.order[i] === realId) {
												store.order.splice(i, 1);
											}
										}
									} else if (!store.order.includes(realId)) {
										store.order.push(realId);
									}
								}
								// Claim this real session so another pending optimistic tab cannot
								// bind to the same session id (rapid 新会话 clicks).
								store.claimedOptSessions = store.claimedOptSessions || new Set();
								store.claimedOptSessions.add(realId);
								const wasAwaiting = store.optimisticActiveId === firstOptKey;
								if (wasAwaiting) store.optimisticActiveId = void 0;
								// Only steer the active tab when this tab is still the one the user
								// is waiting on — switching to another session mid-creation must not
								// have its highlight stolen back ("窜").
								if (wasAwaiting || !store.activeSessionId) store.activeSessionId = realId;
								store.emit();
								return;
							}
						}
						const boundRoom = globalThis.__dshGroupHubStore?.getRoomForSession?.(realId);
						const orderKey = boundRoom ? ("__room__:" + boundRoom) : realId;
						if (!store.order.includes(orderKey)) store.order.push(orderKey);
					},
					notifyPromptSent(sessionId) {
						if (!sessionId) return;
						if (store.noTabsHomeMode || store.homeStandbySessionId === sessionId) {
							store.noTabsHomeMode = false;
							store.homeStandbySessionId = void 0;
							store.awaitingStandbySession = false;
							store.closedIds.delete(sessionId);
							if (!store.order.includes(sessionId)) store.order.push(sessionId);
							store.emit(true);
						}
					}
				};
				globalThis.__dshBrowserTabsStore = store;
			}
			return globalThis.__dshBrowserTabsStore;
		}
		const browserTabOrderMemory = getDshBrowserTabsStore().order;
		function BrowserTaskTabsBar({ sessionId, useSessions, useWorkspaces, open, createNewTab, closeTab, renameTab, tWorkspace }) {
			const store = getDshBrowserTabsStore();
			const storeRev = (0, react.useSyncExternalStore)(store.subscribe, store.getSnapshot, store.getSnapshot);
			const gHub = typeof getDshGroupHubStore === "function" ? getDshGroupHubStore() : globalThis.__dshGroupHubStore;
			const gHubRev = (0, react.useSyncExternalStore)(
				(cb) => (gHub && typeof gHub.subscribe === "function" ? gHub.subscribe(cb) : () => {}),
				() => (gHub && typeof gHub.getSnapshot === "function" ? gHub.getSnapshot() : 0),
				() => 0
			);
			const sessionsState = useSessions((s) => s);
			const workspacesState = useWorkspaces((s) => s);
			const defaultWorkspaceName = tWorkspace ? tWorkspace("workspace.defaultName") : "Default workspace";
			const newSessionLabel = tWorkspace ? tWorkspace("session.new") : "New Session";
			const barRef = (0, react.useRef)(null);
			const addBtnRef = (0, react.useRef)(null);
			const [isOverflowing, setIsOverflowing] = (0, react.useState)(false);
			const [editingTabId, setEditingTabId] = (0, react.useState)(null);
			const [editingValue, setEditingValue] = (0, react.useState)("");
			const [dragState, setDragState] = (0, react.useState)(null);
			const suppressClickRef = (0, react.useRef)(false);

			(0, react.useEffect)(() => {
				if (gHub && !gHub.loaded && typeof gHub.load === "function") {
					gHub.load();
				}
			}, [gHub]);

			(0, react.useEffect)(() => {
				const curId = store.activeSessionId || sessionId || globalThis.__dshActiveSessionId;
				if (!store.noTabsHomeMode || !curId || store.closedIds.has(curId)) return;
				const summary = sessionsState?.byId?.[curId];
				if (summary && (!summary.blank || summary.running || summary.promptAttempted)) {
					store.notifyPromptSent(curId);
				}
			}, [storeRev, sessionId, sessionsState]);

			// Boot cleanup: empty drafts left over from earlier runs must not come back
			// as dozens of "新会话" tabs/rows (closedIds lives in memory only). Run once
			// per load and keep whichever session the app restored.
			(0, react.useEffect)(() => {
				if (store.bootBlanksClosed) return;
				const ids = sessionsState?.ids ?? [];
				if (!ids.length) return;
				const hub = gHub || globalThis.__dshGroupHubStore;
				const curId = globalThis.__dshMainRetainedSessionId ?? store.activeSessionId ?? globalThis.__dshActiveSessionId;
				if (!curId) return;
				store.bootBlanksClosed = true;
				for (const id of ids) {
					const s = sessionsState.byId?.[id];
					if (!s || !s.blank || s.running || s.promptAttempted) continue;
					if (id === curId || hub?.getRoomForSession?.(id)) continue;
					store.closedIds.add(id);
				}
				store.emit();
			}, [sessionsState]);
			const tabIds = (0, react.useMemo)(() => {
				const archivedSet = new Set(workspacesState?.archivedSessionIds ?? []);
				const wsItems = workspacesState?.items ?? [];
				const explicitWsIds = new Set(wsItems.flatMap((w) => w.sessionIds ?? []));
				const allSessionIds = sessionsState?.ids ?? [];
				const byId = sessionsState?.byId ?? {};
				const liveGroupHub = gHub || globalThis.__dshGroupHubStore;
				const isSidebarVisible = (summary) => {
					if (!summary || !summary.id || summary.origin === "subagent") return false;
					if (archivedSet.has(summary.id) || store.closedIds.has(summary.id)) return false;
					// 新建对话的在途占位标签（optimisticTabs）即将认领的新真实会话，不能再多渲染
					// 一个同名标签：否则创建瞬间会同时出现「占位标签 + 真实会话标签」，标签条被挤两次、
					// 宽度/位置来回跳（顶部栏抖动）。等 resolveOptimisticTab() 原地替换占位后再生效。
					if (!store.stableKeys.has(summary.id) && !(store.claimedOptSessions && store.claimedOptSessions.has(summary.id))) {
						let awaitedByOpt = false;
						for (const optMeta of store.optimisticTabs.values()) {
							if (optMeta && optMeta.knownIds && optMeta.knownIds.size > 0 && !optMeta.knownIds.has(summary.id)) { awaitedByOpt = true; break; }
						}
						if (awaitedByOpt) return false;
					}
					// A session that belongs to a group room is represented by the room's
					// own __room__ tab. Letting its bound session through (the old
					// "blank group room" exception) produced TWO tabs for one room — and
					// deleting the room left the session tab behind in the strip.
					if (liveGroupHub?.getRoomForSession?.(summary.id)) return false;
					if (store.noTabsHomeMode && (summary.id === store.homeStandbySessionId || summary.blank)) return false;
					// Blank ("新会话") placeholders behave like any other open session: one
					// tab each, kept until their tab is closed (2026-12-15: creation no longer
					// closes blanks — created conversations accumulate). Hiding non-current
					// blanks made a row
					// vanish whenever the user switched to another session or a room.
					return true;
				};
				const validSet = new Set();
				const validCandidates = [];
				for (const workspace of wsItems) {
					const extraIds = allSessionIds.filter((id) => !explicitWsIds.has(id) && byId[id]?.cwd === workspace.path);
					const wsCandidates = [...(workspace.sessionIds ?? [])].reverse().concat([...extraIds].reverse());
					for (const id of wsCandidates) {
						if (!id || validSet.has(id)) continue;
						const summary = byId[id];
						if (!isSidebarVisible(summary)) continue;
						// Do NOT guess-pair pending optimistic tabs with arbitrary
						// newly-seen sessions here. The authoritative 1:1 bind happens in
						// resolveOptimisticTab(), called with the exact session id from
						// createInWorkspace()'s promise; guess-pairing could bind a tab to
						// an unrelated session and leave highlight/content out of sync ("窜").
						validSet.add(id);
						validCandidates.push(id);
					}
				}
				// NOTE: sessions whose cwd matches no registered workspace used to get a
				// tab from here even though the sidebar tree never renders them (an old
				// workspace of theirs is gone). That is exactly "a tab with no sidebar
				// row". The strip is now a strict subset of the sidebar: workspace
				// sessions + group rooms only.
				const groupRooms = Array.isArray(liveGroupHub?.rooms) ? liveGroupHub.rooms : [];
				for (const rm of groupRooms) {
					if (!rm || !rm.id) continue;
					const roomTabId = "__room__:" + rm.id;
					if (validSet.has(roomTabId) || store.closedIds.has(roomTabId)) continue;
					validSet.add(roomTabId);
					validCandidates.push(roomTabId);
				}
				// Keep in-flight "new conversation" optimistic tabs in the strip/order
				// until their real session id arrives. Dropping them here made the new
				// tab flicker/miss right after clicking 新会话 on the left.
				// 群组创建的在途占位（optMeta.roomId）不进标签条：它只做绑定簿记，
				// 房间标签才是条上唯一代表（否则同名标签一前一后闪现，顶部栏抖动）。
				for (const optId of store.optimisticTabs.keys()) {
					const optMetaHere = store.optimisticTabs.get(optId);
					if (optMetaHere && optMetaHere.roomId) continue;
					if (validSet.has(optId) || store.closedIds.has(optId)) continue;
					validSet.add(optId);
					validCandidates.push(optId);
				}
				// Preserve user-established tab order strictly within the live left-sidebar set (workspace sessions + group rooms).
				// Wait until workspace sessions hydrate before locking group rooms into store.order so initial order matches sidebar top-to-bottom deterministically.
				const wsHydrated = sessionsState?.phase === "ready" || allSessionIds.length > 0 || wsItems.length > 0;
				const nextOrder = [];
				const included = new Set();
				if (wsHydrated) {
					for (const id of store.order) {
						if (validSet.has(id) && !included.has(id)) {
							nextOrder.push(id);
							included.add(id);
						}
					}
				}
				for (const id of validCandidates) {
					if (!included.has(id)) {
						nextOrder.push(id);
						included.add(id);
					}
				}
				if (wsHydrated) {
					store.order.length = 0;
					store.order.push(...nextOrder);
				}
				return [...nextOrder];
			}, [sessionsState, workspacesState, storeRev, gHubRev]);

			const checkOverflow = (0, react.useCallback)(() => {
				const el = barRef.current;
				if (!el) return;
				const over = el.scrollWidth > el.clientWidth + 2 && tabIds.length > 1;
				setIsOverflowing((prev) => prev !== over ? over : prev);
				if (!over && el.scrollLeft !== 0) {
					el.scrollLeft = 0;
				}
			}, [tabIds.length]);

			// Measure after paint instead of in the commit phase: scrollWidth /
			// clientWidth force a synchronous layout, and storeRev bumps on every
			// tab title, icon and streaming update.
			(0, react.useEffect)(() => {
				const rafId = requestAnimationFrame(() => checkOverflow());
				return () => cancelAnimationFrame(rafId);
			}, [checkOverflow, tabIds.length, storeRev]);
			// One ResizeObserver for the bar's lifetime; it used to be re-created on
			// every storeRev bump.
			(0, react.useEffect)(() => {
				const el = barRef.current;
				if (!el || typeof ResizeObserver === "undefined") return;
				let rafId = 0;
				const ro = new ResizeObserver(() => {
					if (rafId) return;
					rafId = requestAnimationFrame(() => {
						rafId = 0;
						checkOverflow();
					});
				});
				ro.observe(el);
				return () => {
					if (rafId) cancelAnimationFrame(rafId);
					ro.disconnect();
				};
			}, [checkOverflow]);

			(0, react.useEffect)(() => {
				const el = barRef.current;
				if (!el) return;
				const onWheel = (e) => {
					const over = el.scrollWidth > el.clientWidth + 2 && tabIds.length > 1;
					if (!over) {
						if (el.scrollLeft !== 0) el.scrollLeft = 0;
						return;
					}
					const delta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
					if (delta === 0) return;
					e.preventDefault();
					const maxScroll = Math.max(0, el.scrollWidth - el.clientWidth);
					el.scrollLeft = Math.max(0, Math.min(maxScroll, el.scrollLeft + delta));
				};
				el.addEventListener("wheel", onWheel, { passive: false });
				return () => el.removeEventListener("wheel", onWheel);
			}, [tabIds.length]);

			const commitRename = (tabId, rawVal) => {
				setEditingTabId((curr) => curr === tabId ? null : curr);
				const trimmed = (rawVal ?? "").trim();
				if (!trimmed) return;
				if (typeof tabId === "string" && tabId.startsWith("__room__:")) {
					const roomId = tabId.slice("__room__:".length);
					gHub?.renameRoom?.(roomId, trimmed);
					return;
				}
				store.setCustomTitle(tabId, trimmed);
				if (!store.optimisticTabs.has(tabId)) {
					renameTab?.(tabId, trimmed);
				}
			};

			const startTabPointerDown = (e, tabId) => {
				if (e.button !== 0) return;
				if (editingTabId !== null) return;
				const targetEl = e.target;
				if (targetEl instanceof HTMLElement && (targetEl.closest("button") || targetEl.closest("input"))) return;
				const barEl = barRef.current;
				const tabEl = e.currentTarget;
				if (!barEl || !(tabEl instanceof HTMLElement)) return;

				suppressClickRef.current = false;
				const initialRect = tabEl.getBoundingClientRect();
				let naturalLeft = initialRect.left;
				const tabWidth = initialRect.width;
				let startX = e.clientX;
				let moved = false;
				const pointerId = e.pointerId;

				const onPointerMove = (moveEvent) => {
					const rawDx = moveEvent.clientX - startX;
					if (!moved && Math.abs(rawDx) < 12) return;
					if (!moved) {
						moved = true;
						suppressClickRef.current = true;
						try {
							tabEl.setPointerCapture(pointerId);
						} catch (_e) {}
					}
					const barRect = barEl.getBoundingClientRect();
					const addRect = addBtnRef.current ? addBtnRef.current.getBoundingClientRect() : null;
					const rightLimit = addRect ? Math.min(barRect.right, addRect.left - 4) : barRect.right;
					const minDx = barRect.left - naturalLeft;
					const maxDx = Math.max(minDx, rightLimit - (naturalLeft + tabWidth));
					const clampedDx = Math.max(minDx, Math.min(maxDx, rawDx));
					const draggedCenter = naturalLeft + clampedDx + tabWidth / 2;

					const curIdx = store.order.indexOf(tabId);
					if (curIdx !== -1) {
						const tabNodes = Array.from(barEl.querySelectorAll('[role="tab"]'));
						let targetIdx = curIdx;
						for (let i = 0; i < tabNodes.length; i++) {
							const node = tabNodes[i];
							const nodeId = node.getAttribute("data-tab-session-id");
							if (!nodeId || nodeId === tabId) continue;
							const rect = node.getBoundingClientRect();
							const mid = rect.left + rect.width / 2;
							if (i < curIdx && draggedCenter < mid) {
								targetIdx = i;
								break;
							}
							if (i > curIdx && draggedCenter > mid) {
								targetIdx = i;
							}
						}
						if (targetIdx !== curIdx) {
							const step = tabWidth + 6;
							const shift = (targetIdx - curIdx) * step;
							const next = [...store.order];
							const [item] = next.splice(curIdx, 1);
							next.splice(targetIdx, 0, item);
							store.order.length = 0;
							store.order.push(...next);
							naturalLeft += shift;
							startX += shift;
							const adjustedRawDx = moveEvent.clientX - startX;
							const nextMinDx = barRect.left - naturalLeft;
							const nextMaxDx = Math.max(nextMinDx, rightLimit - (naturalLeft + tabWidth));
							const nextClampedDx = Math.max(nextMinDx, Math.min(nextMaxDx, adjustedRawDx));
							setDragState({ tabId, dx: nextClampedDx });
							store.emit(true);
							return;
						}
					}
					setDragState({ tabId, dx: clampedDx });
				};

				const finishPointer = () => {
					window.removeEventListener("pointermove", onPointerMove);
					window.removeEventListener("pointerup", finishPointer);
					window.removeEventListener("pointercancel", finishPointer);
					window.removeEventListener("blur", finishPointer);
					if (moved) {
						setDragState(null);
						setTimeout(() => {
							suppressClickRef.current = false;
						}, 40);
					}
				};

				window.addEventListener("pointermove", onPointerMove);
				window.addEventListener("pointerup", finishPointer);
				window.addEventListener("pointercancel", finishPointer);
				window.addEventListener("blur", finishPointer);
			};

			const rawActiveId = store.optimisticActiveId || store.activeSessionId || sessionId || globalThis.__dshActiveSessionId;
			const activeBoundRoomId = gHub?.activeRoomMode && gHub?.activeRoomId
				? gHub.activeRoomId
				: (rawActiveId ? gHub?.getRoomForSession?.(rawActiveId) : null);
			const effectiveActiveId = activeBoundRoomId ? ("__room__:" + activeBoundRoomId) : rawActiveId;

			(0, react.useEffect)(() => {
				const bar = barRef.current;
				if (!bar || !effectiveActiveId) return;
				const nodes = bar.querySelectorAll('[role="tab"]');
				for (let i = 0; i < nodes.length; i++) {
					const node = nodes[i];
					if (node.getAttribute("data-tab-session-id") === effectiveActiveId) {
						if (typeof node.scrollIntoView === "function") {
							node.scrollIntoView({ behavior: "auto", inline: "nearest", block: "nearest" });
						}
						break;
					}
				}
			}, [effectiveActiveId, tabIds.length]);

			return (0, react_jsx_runtime.jsxs)("div", {
				ref: barRef,
				className: 'wSkVaW_browserTabsBar',
				role: "tablist",
				"aria-label": "Browser task tabs",
				"data-browser-task-tabs": "",
				"data-overflow": isOverflowing ? "true" : "false",
				children: [
					tabIds.map((tabId) => {
						const isGroupRoomTab = typeof tabId === "string" && tabId.startsWith("__room__:");
						const groupRoomId = isGroupRoomTab ? tabId.slice("__room__:".length) : null;
						const groupRoom = groupRoomId ? (gHub?.rooms ?? []).find((r) => r.id === groupRoomId) : null;
						const summary = isGroupRoomTab ? void 0 : sessionsState?.byId?.[tabId];
						const optTab = isGroupRoomTab ? void 0 : store.optimisticTabs.get(tabId);
						const isActive = tabId === effectiveActiveId;
						const ws = isGroupRoomTab ? void 0 : (workspacesState?.items ?? []).find((w) => w.sessionIds.includes(tabId) || (summary?.cwd && w.path === summary.cwd) || (optTab?.workspaceId && w.workspaceId === optTab.workspaceId));
						const wsLabel = ws ? workspaceDisplayTitle(ws.title, defaultWorkspaceName) : "";
						const customTitle = isGroupRoomTab ? void 0 : store.getCustomTitle(tabId);
						const memoryTitle = isGroupRoomTab ? void 0 : store.titleMemory.get(tabId);
						const rawTitle = isGroupRoomTab
							? (groupRoom?.name || store.getCustomTitle(tabId) || "群组协同会话")
							: (customTitle || (summary?.blank ? newSessionLabel : (summary?.title?.trim() || summary?.displayTitle || optTab?.title || memoryTitle || newSessionLabel)));
						// Remember the last real title so a tab whose summary is missing
						// still shows its name instead of falling back to 新会话.
						if (!isGroupRoomTab && !summary?.blank && rawTitle && rawTitle !== newSessionLabel) store.titleMemory.set(tabId, rawTitle);
						const showWsBadge = !isGroupRoomTab && (workspacesState?.items?.length ?? 0) > 1 && wsLabel !== "";
						const tooltipText = isGroupRoomTab ? \`群组 · \${rawTitle}\` : (wsLabel ? \`\${wsLabel} · \${rawTitle}\` : rawTitle);
						const isEditing = editingTabId === tabId;
						const isDragging = dragState?.tabId === tabId;
						const reactKey = store.stableKeys.get(tabId) ?? tabId;
						const activateTab = () => {
							if (isGroupRoomTab) {
								store.optimisticActiveId = void 0;
								open?.(tabId);
								return;
							}
							if (store.optimisticTabs.has(tabId)) {
								store.optimisticActiveId = tabId;
								store.emit(true);
								globalThis.__dshGroupHubStore?.syncActiveTabSession?.(tabId);
								globalThis.__dshSelectMainPanel?.(null);
							} else {
								store.optimisticActiveId = void 0;
								globalThis.__dshGroupHubStore?.syncActiveTabSession?.(tabId);
								globalThis.__dshSelectMainPanel?.(null);
								open?.(tabId);
							}
						};
						return (0, react_jsx_runtime.jsxs)("div", {
							role: "tab",
							tabIndex: 0,
							"aria-selected": isActive,
							"data-tab-session-id": tabId,
							"data-tab-kind": isGroupRoomTab ? "group-room" : "session",
							"data-tab-room-id": groupRoomId || void 0,
							title: tooltipText,
							style: isDragging ? { transform: \`translate3d(\${dragState.dx}px, 0px, 0px)\` } : void 0,
							className: clsx(
								'wSkVaW_browserTab',
								isActive && 'wSkVaW_browserTabActive',
								isDragging && 'wSkVaW_browserTabDragging'
							),
							onPointerDown: (e) => startTabPointerDown(e, tabId),
							onClick: () => {
								if (suppressClickRef.current || isEditing) return;
								activateTab();
							},
							onDoubleClick: (e) => {
								const targetEl = e.target;
								if (targetEl instanceof HTMLElement && targetEl.closest("button")) return;
								e.stopPropagation();
								e.preventDefault();
								setEditingTabId(tabId);
								setEditingValue(rawTitle);
							},
							onKeyDown: (e) => {
								if (e.target !== e.currentTarget || isEditing) return;
								if (e.key === "Enter" || e.key === " ") {
									e.preventDefault();
									activateTab();
								}
							},
							children: [
								isEditing ? (0, react_jsx_runtime.jsx)("input", {
									type: "text",
									"data-tab-rename-input": "",
									className: 'wSkVaW_browserTabRenameInput',
									autoFocus: true,
									value: editingValue,
									onFocus: (e) => e.currentTarget.select(),
									onChange: (e) => setEditingValue(e.target.value),
									onClick: (e) => e.stopPropagation(),
									onDoubleClick: (e) => e.stopPropagation(),
									onPointerDown: (e) => e.stopPropagation(),
									onMouseDown: (e) => e.stopPropagation(),
									onKeyDown: (e) => {
										e.stopPropagation();
										if (e.key === "Enter") {
											e.preventDefault();
											commitRename(tabId, editingValue);
										} else if (e.key === "Escape") {
											e.preventDefault();
											setEditingTabId(null);
										}
									},
									onBlur: () => commitRename(tabId, editingValue)
								}) : (0, react_jsx_runtime.jsxs)("span", {
									className: 'wSkVaW_browserTabTitle',
									children: [
										rawTitle
									]
								}),
								showWsBadge && !isEditing && (0, react_jsx_runtime.jsx)("span", {
									className: 'wSkVaW_browserTabWs',
									children: wsLabel
								}),
								(0, react_jsx_runtime.jsx)("button", {
									type: "button",
									className: 'wSkVaW_browserTabClose',
									"aria-label": \`Close \${rawTitle}\`,
									onPointerDown: (e) => e.stopPropagation(),
									onClick: (e) => {
										e.stopPropagation();
										closeTab?.(tabId, tabIds, effectiveActiveId);
									},
									children: (0, react_jsx_runtime.jsx)("svg", {
										width: 12,
										height: 12,
										viewBox: "0 0 12 12",
										fill: "none",
										"aria-hidden": "true",
										children: (0, react_jsx_runtime.jsx)("path", {
											d: "M3 3L9 9M9 3L3 9",
											stroke: "currentColor",
											strokeWidth: "1.3",
											strokeLinecap: "round"
										})
									})
								})
							]
						}, reactKey);
					}),
					(0, react_jsx_runtime.jsx)("button", {
						ref: addBtnRef,
						type: "button",
						className: 'wSkVaW_browserTabAdd',
						"aria-label": "New conversation tab",
						title: newSessionLabel,
						onClick: () => {
							createNewTab?.(sessionId);
						},
						children: (0, react_jsx_runtime.jsx)("svg", {
							width: 14,
							height: 14,
							viewBox: "0 0 14 14",
							fill: "none",
							"aria-hidden": "true",
							children: (0, react_jsx_runtime.jsx)("path", {
								d: "M7 2.75V11.25M2.75 7H11.25",
								stroke: "currentColor",
								strokeWidth: "1.4",
								strokeLinecap: "round"
							})
						})
					})
				]
			});
		}
		function ConversationHeader({ sessionId, useSession, useConversation, useSessions, useWorkspaces, open, createNewTab, closeTab, renameTab, tWorkspace, renderSlot }) {
			const store = getDshBrowserTabsStore();
			const storeRev = (0, react.useSyncExternalStore)(store.subscribe, store.getSnapshot, store.getSnapshot);
			const session = useSession((s) => s);
			const conversation = useConversation((s) => s);
			const forceHero = store.noTabsHomeMode || (sessionId !== void 0 && store.closedIds.has(sessionId));
			const blank = forceHero || session === void 0 || conversation === void 0 || session.blank && conversationPhase(session, conversation) === "blank" || (typeof globalThis.__dshIsBlankGroupRoom === "function" && globalThis.__dshIsBlankGroupRoom(sessionId, session));
			void storeRev;
			return (0, react_jsx_runtime.jsxs)("header", {
				className: clsx(ConversationRoot_module_css_default.header, blank && ConversationRoot_module_css_default.headerBlank),
				"data-window-drag": true,
				children: [(0, react_jsx_runtime.jsx)("div", {
					className: ConversationRoot_module_css_default.headerLeading,
					"data-conversation-header-leading": "",
					children: renderSlot("conversation.header.leading", {})
				}), (0, react_jsx_runtime.jsxs)("div", {
					className: ConversationRoot_module_css_default.titleRow,
					// Upstream alignment: the tab strip is portal-mounted by the harness
					// plugin into [data-dsh-harness-tabs-anchor] (grid column 2). Rendering
					// BrowserTaskTabsBar here as well mounted a SECOND bar inside titleRow
					// (0-width, 11 duplicate tab nodes) — one bar is enough.
					children: [sessionId !== void 0 && renderSlot("conversation.session.header", { hideChrome: blank })]
				})]
			});
		}
`;

// NOTE: the brand-official patch (hiding OfficialBrandMark/OfficialBrandName)
// was retired in favour of the dsh-harness-community plugin's brand-policy CSS
// (mountBrandPolicy in vendor/dsh-harness-community/glue.js). The official
// module only feeds the `sidebar.brand.*` slots, so hiding the slot containers
// by CSS-module suffix (`[class$="_brandMark"]` ...) is exactly equivalent and
// survives upstream rebuilds without rewriting official files.
