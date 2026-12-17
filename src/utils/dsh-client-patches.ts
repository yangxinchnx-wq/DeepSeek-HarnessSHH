import fs from 'node:fs';
import path from 'node:path';
import { SSH_CLIENT_CSS_APPEND, SSH_CLIENT_RUNTIME_COMPONENTS } from '../../ssh/index.ts';
import {
  buildLuminexPresetCss,
  buildLuminexCanvasRuntimeCode,
} from './luminex-theme.ts';

// Injected store emits used to call `typeof react_dom?.flushSync`, but the
// injected snippets live inside the upstream bundles, where `react_dom` is not
// declared → `ReferenceError: react_dom is not defined` on every sync emit.
// The plugin glue publishes `globalThis.__dshFlushSync`; upgrade shims rewrite
// already-patched bundles to use it.
const FLUSH_SYNC_OLD_RE =
  /if \(sync && typeof react_dom\?\.flushSync === "function"\) \{\s*try \{\s*react_dom\.flushSync\(notifyAll\);\s*return;\s*\} catch \(_e\) \{\}\s*\}/g;
const FLUSH_SYNC_NEW =
  'if (sync) {\n\t\t\t\t\t\t\ttry {\n\t\t\t\t\t\t\t\tvar flushSyncFn = globalThis.__dshFlushSync;\n\t\t\t\t\t\t\t\tif (typeof flushSyncFn === "function") {\n\t\t\t\t\t\t\t\t\tflushSyncFn(notifyAll);\n\t\t\t\t\t\t\t\t\treturn;\n\t\t\t\t\t\t\t\t}\n\t\t\t\t\t\t\t} catch (_e) {}\n\t\t\t\t\t\t}';

const BROWSER_TAB_CSS_APPEND =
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
  SSH_CLIENT_CSS_APPEND;

const BROWSER_TASK_TABS_COMPONENT = `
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
			const sshStore = getDshSshStore();
			const sshRev = (0, react.useSyncExternalStore)(sshStore.subscribe, sshStore.getSnapshot, sshStore.getSnapshot);
			void sshRev;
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
						const tabSshState = isGroupRoomTab ? void 0 : sshStore.getSession(tabId);
						const tabSshBadge = tabSshState?.tabBadgeState ?? "none";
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
										(0, react_jsx_runtime.jsx)("span", {
											className: "dsh_ssh_tab_title_text",
											children: rawTitle
										}),
										tabSshBadge === "connected" ? (0, react_jsx_runtime.jsx)("span", {
											className: "dsh_ssh_tab_suffix dsh_ssh_tab_suffix_green",
											"data-testid": "tab-ssh-suffix",
											"data-ssh-badge": "connected",
											children: "ssh"
										}) : tabSshBadge === "failed_after_success" ? (0, react_jsx_runtime.jsx)("span", {
											className: "dsh_ssh_tab_suffix dsh_ssh_tab_suffix_red",
											"data-testid": "tab-ssh-suffix",
											"data-ssh-badge": "failed_after_success",
											children: "ssh"
										}) : null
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
${SSH_CLIENT_RUNTIME_COMPONENTS}`;

// NOTE: the brand-official patch (hiding OfficialBrandMark/OfficialBrandName)
// was retired in favour of the dsh-harness-community plugin's brand-policy CSS
// (mountBrandPolicy in vendor/dsh-harness-community/glue.js). The official
// module only feeds the `sidebar.brand.*` slots, so hiding the slot containers
// by CSS-module suffix (`[class$="_brandMark"]` ...) is exactly equivalent and
// survives upstream rebuilds without rewriting official files.

function patchConversationClient(rootDir: string): void {
  const filePath = path.join(
    rootDir,
    'node_modules',
    '@deepseek-ai',
    'dsh-client-ui-conversation',
    'lib',
    'client.js',
  );
  const PATCH_NAME = 'client-ui-conversation';
  if (!fs.existsSync(filePath)) {
    markMissing(PATCH_NAME, filePath);
    return;
  }
  let content = fs.readFileSync(filePath, 'utf8');
  if (content.includes('function getDshBrowserTabsStore(')) {
    // Upgrade: strip the inline `style:{flex:"0 1 auto"}` pinned on the header's
    // title cluster. It froze the cluster at content width, so the header
    // utilities (☰ ⋯ ⧉) stayed glued to the title instead of sitting at the
    // header's right edge (upstream flexes the cluster to fill the row).
    const clusterPinnedOld = 'className: ConversationRoot_module_css_default.titleCluster,\n\t\t\t\t\tstyle: { flex: "0 1 auto" },\n\t\t\t\t\tchildren: [';
    const clusterPinnedNew = 'className: ConversationRoot_module_css_default.titleCluster,\n\t\t\t\t\tchildren: [';
    if (content.includes(clusterPinnedOld)) {
      content = content.replace(clusterPinnedOld, clusterPinnedNew);
      if (!DSH_PATCH_VERIFY_ONLY) fs.writeFileSync(filePath, content, 'utf8');
    }
    // Upgrade: drop the redundant inline BrowserTaskTabsBar inside titleRow. The
    // harness plugin already portal-mounts the strip into the header's tabs anchor;
    // rendering it here too produced a second (0-width) bar with duplicate tab nodes.
    const inlineBarRe = /children: \[\(0, react_jsx_runtime\.jsx\)\(BrowserTaskTabsBar, \{[\s\S]{0,220}?tWorkspace\s*\}\), /;
    if (inlineBarRe.test(content)) {
      content = content.replace(inlineBarRe, 'children: [');
      if (!DSH_PATCH_VERIFY_ONLY) fs.writeFileSync(filePath, content, 'utf8');
    }
    // Upgrade: a room-bound session must never get its own tab (it duplicated the
    // room tab and survived room deletion). Applies to already-patched bundles.
    const roomDupOld = 'if (liveGroupHub?.getRoomForSession?.(summary.id) && !(typeof globalThis.__dshIsBlankGroupRoom === "function" && globalThis.__dshIsBlankGroupRoom(summary.id))) return false;';
    const roomDupNew = 'if (liveGroupHub?.getRoomForSession?.(summary.id)) return false;';
    if (content.includes(roomDupOld)) {
      content = content.replace(roomDupOld, roomDupNew);
      if (!DSH_PATCH_VERIFY_ONLY) fs.writeFileSync(filePath, content, 'utf8');
    }
    // Upgrade: the tab strip used to hide room-bound sessions unconditionally,
    // matching the old workspace rule. Blank group rooms do not surface their
    // bound session, so such sessions must be able to hold a tab again.
    const stripOld = 'if (archivedSet.has(summary.id) || store.closedIds.has(summary.id) || liveGroupHub?.getRoomForSession?.(summary.id)) return false;';
    const stripNew = 'if (archivedSet.has(summary.id) || store.closedIds.has(summary.id)) return false;\n\t\t\t\t\tif (liveGroupHub?.getRoomForSession?.(summary.id) && !(typeof globalThis.__dshIsBlankGroupRoom === "function" && globalThis.__dshIsBlankGroupRoom(summary.id, summary))) return false;';
    if (content.includes(stripOld)) {
      content = content.replace(stripOld, stripNew);
      if (!DSH_PATCH_VERIFY_ONLY) fs.writeFileSync(filePath, content, 'utf8');
    }
    // Fix 2026-12-14: group rooms stuck on the welcome hero forever. The blank
    // check consulted only the Superagent hub mirror (room.messages), but the
    // native room composer posts the human turn to the bound harness session
    // (/api/session/prompt) — the hub never learns about it. The check must
    // also accept a session hint (content / running / promptAttempted) as
    // proof that the room is in use. Threads the hint through every call site
    // that has the session/summary object in scope.
    const blankHintFnOld = 'globalThis.__dshIsBlankGroupRoom = function (sessionId) {\n\t\t\t\ttry {\n\t\t\t\t\tvar g = globalThis.__dshGroupHubStore;';
    const blankHintFnNew = 'globalThis.__dshIsBlankGroupRoom = function (sessionId, sessionHint) {\n\t\t\t\ttry {\n\t\t\t\t\tif (sessionHint && (sessionHint.blank === false || sessionHint.running === true || sessionHint.promptAttempted === true)) return false;\n\t\t\t\t\tvar g = globalThis.__dshGroupHubStore;';
    if (content.includes(blankHintFnOld)) {
      content = content.replace(blankHintFnOld, blankHintFnNew);
      if (!DSH_PATCH_VERIFY_ONLY) fs.writeFileSync(filePath, content, 'utf8');
    }
    const blankHintHeaderOld = 'conversationPhase(session, conversation) === "blank" || (typeof globalThis.__dshIsBlankGroupRoom === "function" && globalThis.__dshIsBlankGroupRoom(sessionId))';
    const blankHintHeaderNew = 'conversationPhase(session, conversation) === "blank" || (typeof globalThis.__dshIsBlankGroupRoom === "function" && globalThis.__dshIsBlankGroupRoom(sessionId, session))';
    if (content.includes(blankHintHeaderOld)) {
      content = content.replace(blankHintHeaderOld, blankHintHeaderNew);
      if (!DSH_PATCH_VERIFY_ONLY) fs.writeFileSync(filePath, content, 'utf8');
    }
    const blankHintRootOld = 'const groupBlank = typeof globalThis.__dshIsBlankGroupRoom === "function" && globalThis.__dshIsBlankGroupRoom(sessionId);';
    const blankHintRootNew = 'const groupBlank = typeof globalThis.__dshIsBlankGroupRoom === "function" && globalThis.__dshIsBlankGroupRoom(sessionId, session);';
    if (content.includes(blankHintRootOld)) {
      content = content.replace(blankHintRootOld, blankHintRootNew);
      if (!DSH_PATCH_VERIFY_ONLY) fs.writeFileSync(filePath, content, 'utf8');
    }
    const blankHintTitleOld = '(typeof globalThis.__dshIsBlankGroupRoom === "function" && globalThis.__dshIsBlankGroupRoom(session.id))) return null;';
    const blankHintTitleNew = '(typeof globalThis.__dshIsBlankGroupRoom === "function" && globalThis.__dshIsBlankGroupRoom(session.id, session))) return null;';
    if (content.includes(blankHintTitleOld)) {
      content = content.replace(blankHintTitleOld, blankHintTitleNew);
      if (!DSH_PATCH_VERIFY_ONLY) fs.writeFileSync(filePath, content, 'utf8');
    }
    const blankHintStripOld = '(typeof globalThis.__dshIsBlankGroupRoom === "function" && globalThis.__dshIsBlankGroupRoom(summary.id))) return false;';
    const blankHintStripNew = '(typeof globalThis.__dshIsBlankGroupRoom === "function" && globalThis.__dshIsBlankGroupRoom(summary.id, summary))) return false;';
    if (content.includes(blankHintStripOld)) {
      content = content.replace(blankHintStripOld, blankHintStripNew);
      if (!DSH_PATCH_VERIFY_ONLY) fs.writeFileSync(filePath, content, 'utf8');
    }
    const heroFishStub = 'function HeroFish() {\n\t\t\treturn null;\n\t\t}';
    const heroFishUpstream = 'function HeroFish({hovering}){return(0,react_jsx_runtime.jsx)(`svg`,{className:HeroShell_module_css_default.fish,width:34,height:34*_deepseek_ai_dsh_client_ui_primitives_client.FISH_LOGO_VIEWBOX.height/_deepseek_ai_dsh_client_ui_primitives_client.FISH_LOGO_VIEWBOX.width,viewBox:`0 0 ${_deepseek_ai_dsh_client_ui_primitives_client.FISH_LOGO_VIEWBOX.width} ${_deepseek_ai_dsh_client_ui_primitives_client.FISH_LOGO_VIEWBOX.height}`,fill:`none`,"aria-hidden":`true`,children:(0,react_jsx_runtime.jsx)(`path`,{d:_deepseek_ai_dsh_client_ui_primitives_client.FISH_LOGO_PATH,fill:`currentColor`,children:hovering&&(0,react_jsx_runtime.jsx)(`animate`,{attributeName:`d`,values:`${_deepseek_ai_dsh_client_ui_primitives_client.FISH_LOGO_PATH};${HERO_SWIM_UP_PATH};${_deepseek_ai_dsh_client_ui_primitives_client.FISH_LOGO_PATH};${HERO_SWIM_DOWN_PATH};${_deepseek_ai_dsh_client_ui_primitives_client.FISH_LOGO_PATH}`,keyTimes:`0;0.35;0.55;0.75;1`,calcMode:`spline`,keySplines:`0.45 0 0.55 1;0.45 0 0.55 1;0.45 0 0.55 1;0.45 0 0.55 1`,dur:`1.6s`,repeatCount:`indefinite`})})})}';
    if (content.includes(heroFishStub)) {
      // Upgrade: restore the upstream HeroFish whale icon. An earlier
      // "Focus Mode" pass stubbed the icon out; the user wants it back.
      content = content.replace(heroFishStub, heroFishUpstream);
      if (!DSH_PATCH_VERIFY_ONLY) fs.writeFileSync(filePath, content, 'utf8');
    }
    // Upgrade 2026-12-17（用户反馈：左侧对话比顶部选项卡多 / 归档=删除）：
    // 关闭任意会话标签都必须归档该会话，让侧栏行与标签一起消失（严格 1:1，
    // 重启后也一致）；旧逻辑只归档空白占位，非空白会话关闭标签后只剩侧栏行没有选项卡。
    const closeArchiveBlock = (indent: string) =>
      indent + '// 关闭会话标签 = 归档该会话：侧栏行与标签同步消失，保持 1:1；\n' +
      indent + '// 归档可在「视图选项 → 全部对话（显示已归档）」中恢复。\n' +
      indent + 'try {\n' +
      indent + '\tPromise.resolve(workspaceNavigation.archiveSession(targetId, { stopActivity: true })).catch(() => {});\n' +
      indent + '} catch (_e) {}';
    const closeTabCondRe = /([\t]*)\/\/ Only blank tabs are archived on close[^\n]*\n(?:[\t]*\/\/[^\n]*\n)*[\t]*if \(summary\?\.blank\) \{\n[\t]*workspaceNavigation\.archiveSession\(targetId, \{ stopActivity: true \}\);\n[\t]*\}/;
    if (closeTabCondRe.test(content)) {
      content = content.replace(closeTabCondRe, (_m, indent) => closeArchiveBlock(indent));
      if (!DSH_PATCH_VERIFY_ONLY) fs.writeFileSync(filePath, content, 'utf8');
    }
    const closeTabRestCondRe = /([\t]*)if \(summary\?\.blank\) \{\n[\t]*workspaceNavigation\.archiveSession\(targetId, \{ stopActivity: true \}\);\n[\t]*\}/;
    if (closeTabRestCondRe.test(content)) {
      content = content.replace(closeTabRestCondRe, (_m, indent) => closeArchiveBlock(indent));
      if (!DSH_PATCH_VERIFY_ONLY) fs.writeFileSync(filePath, content, 'utf8');
    }
    const closeTabLastOld = 'workspaceNavigation.startSession();\n\t\t\t\t\tworkspaceNavigation.archiveSession(targetId, { stopActivity: true });';
    if (content.includes(closeTabLastOld)) {
      content = content.replace(closeTabLastOld, 'workspaceNavigation.startSession();\n' + closeArchiveBlock('\t\t\t\t\t'));
      if (!DSH_PATCH_VERIFY_ONLY) fs.writeFileSync(filePath, content, 'utf8');
    }
    const closeTabRestOld = 'store.emit(true);\n\t\t\t\tworkspaceNavigation.archiveSession(targetId, { stopActivity: true });\n\t\t\t};';
    if (content.includes(closeTabRestOld)) {
      content = content.replace(closeTabRestOld, 'store.emit(true);\n' + closeArchiveBlock('\t\t\t\t') + '\n\t\t\t};');
      if (!DSH_PATCH_VERIFY_ONLY) fs.writeFileSync(filePath, content, 'utf8');
    }
    // Upgrade 2026-12-17（群组创建顶部栏抖动）：房间创建时占位标签被 unshift 到
    // 队首、真实房间标签由 enterGroupRoom 追加在队尾——同名标签一前一后闪现再
    // 消失。房间场景占位标签只做绑定簿记，不再进入标签条顺序。
    const roomOptBindOld = 'if (targetRoomId && gStore?.bindSessionToRoom) {\n\t\t\t\t\tgStore.bindSessionToRoom(tempId, targetRoomId);\n\t\t\t\t}';
    if (content.includes(roomOptBindOld)) {
      const bindIdx = content.indexOf(roomOptBindOld);
      const unshiftPos = content.indexOf('store.order.unshift(tempId);', bindIdx);
      if (unshiftPos !== -1 && unshiftPos - bindIdx < 700) {
        const between = content.slice(bindIdx + roomOptBindOld.length, unshiftPos);
        content = content.slice(0, bindIdx) + roomOptBindOld +
          '\n\t\t\t\t// 群组创建：占位标签不进标签条（房间标签由 enterGroupRoom 追加在队尾，占位进队首会造成双重闪现）' +
          between +
          'if (!targetRoomId) {\n\t\t\t\t\tstore.order.unshift(tempId);\n\t\t\t\t}' +
          content.slice(unshiftPos + 'store.order.unshift(tempId);'.length);
        if (!DSH_PATCH_VERIFY_ONLY) fs.writeFileSync(filePath, content, 'utf8');
      }
    }
    const tabRevDead = 'const tabRev = (0, react.useSyncExternalStore)(tabStore.subscribe, tabStore.getSnapshot);\n\t\t\tvoid gRev;\n\t\t\tvoid tabRev;';
    if (content.includes(tabRevDead)) {
      // Upgrade: drop the voided tab-store subscription in HeroShell and
      // DshGroupRoomNativeBar — selection.set (session switch) and the hub
      // store emit (room switch / blank-state change) already re-render them;
      // the dead subscription re-rendered both on every tab emit (jank).
      content = content.split(tabRevDead).join('void gRev;');
      if (!DSH_PATCH_VERIFY_ONLY) fs.writeFileSync(filePath, content, 'utf8');
    }
    // Upgrade: the injected tab store called `typeof react_dom?.flushSync`, but
    // react_dom is not declared in this upstream module scope — every sync emit
    // threw `ReferenceError: react_dom is not defined` (page-level exception on
    // room enter/delete). Resolve the helper the plugin glue publishes instead.
    if (/typeof react_dom\?\.flushSync/.test(content)) {
      content = content.replace(FLUSH_SYNC_OLD_RE, FLUSH_SYNC_NEW);
      if (!DSH_PATCH_VERIFY_ONLY) fs.writeFileSync(filePath, content, 'utf8');
    }
    // Upgrade: revert the "blank tab only for the current session" rule. Hiding
    // non-current blank tabs (and rows) made a session vanish from the sidebar
    // whenever the user switched to another session or a group room. Blank
    // placeholders are open sessions now — createNewTab closes the previous one.
    const blankTabOld = 'if (store.noTabsHomeMode && (summary.id === store.homeStandbySessionId || summary.blank)) return false;\n\t\t\t\t\tconst __dshCurrentTabSession = globalThis.__dshMainRetainedSessionId ?? store.activeSessionId ?? store.homeStandbySessionId ?? sessionId ?? globalThis.__dshActiveSessionId;\n\t\t\t\t\tif (summary.blank && summary.id !== __dshCurrentTabSession) return false;';
    if (content.includes('__dshCurrentTabSession')) {
      content = content.replace(blankTabOld, 'if (store.noTabsHomeMode && (summary.id === store.homeStandbySessionId || summary.blank)) return false;');
      content = content.replace(/if \(summary\.blank && summary\.id !== __dshCurrentTabSession\) return false;\n\t*/, '');
      if (!DSH_PATCH_VERIFY_ONLY) fs.writeFileSync(filePath, content, 'utf8');
    }
    // Upgrade: drop the "session outside every workspace" tab source. Such a
    // session never renders a sidebar row, so its tab was an orphan (user: "顶部
    // 多，侧栏找不到对应会话"). The strip must stay a strict subset of the sidebar.
    const orphanTabRe = /for \(const id of allSessionIds\) \{\s*if \(!id \|\| validSet\.has\(id\)\) continue;\s*const summary = byId\[id\];\s*if \(!summary \|\| summary\.blank \|\| wsPaths\.has\(summary\.cwd\) \|\| !isSidebarVisible\(summary\)\) continue;\s*validSet\.add\(id\);\s*validCandidates\.push\(id\);\s*\}\s*const groupRooms/;
    if (orphanTabRe.test(content)) {
      content = content.replace(orphanTabRe, 'const groupRooms');
      if (!DSH_PATCH_VERIFY_ONLY) fs.writeFileSync(filePath, content, 'utf8');
    }
    // Upgrade: 新建会话 must not pile up blank placeholders. The old loop kept the
    // blank the user was standing on (it is already in store.order), so every
    // click added another "新会话" tab/row. Close every unused blank instead.
    const blankPileNew = 'for (const id of sessSnap.ids ?? []) {\n\t\t\t\t\t\tconst blankSummary = sessSnap.byId[id];\n\t\t\t\t\t\tif (!blankSummary || !blankSummary.blank || blankSummary.running || blankSummary.promptAttempted) continue;\n\t\t\t\t\t\tif (gStore?.getRoomForSession?.(id)) continue;\n\t\t\t\t\t\tstore.closedIds.add(id);\n\t\t\t\t\t}';
    const blankPileOldA = /for \(const id of sessSnap\.ids \?\? \[\]\) \{\s*if \(!store\.order\.includes\(id\) && !store\.stableKeys\.has\(id\) && sessSnap\.byId\[id\]\?\.blank && !sessSnap\.byId\[id\]\?\.running && !sessSnap\.byId\[id\]\?\.promptAttempted\) \{\s*store\.closedIds\.add\(id\);\s*\}\s*\}/;
    const blankPileOldB = /for \(const id of sessSnap\.ids \?\? \[\]\) \{\s*const blankSummary = sessSnap\.byId\[id\];\s*if \(!blankSummary \|\| !blankSummary\.blank \|\| blankSummary\.running \|\| blankSummary\.promptAttempted\) continue;\s*if \(id === currentSessionId\) \{\s*store\.closedIds\.add\(id\);\s*continue;\s*\}\s*if \(!store\.order\.includes\(id\) && !store\.stableKeys\.has\(id\)\) store\.closedIds\.add\(id\);\s*\}/;
    if (blankPileOldA.test(content) || blankPileOldB.test(content)) {
      content = content.replace(blankPileOldA, blankPileNew).replace(blankPileOldB, blankPileNew);
      if (!DSH_PATCH_VERIFY_ONLY) fs.writeFileSync(filePath, content, 'utf8');
    }
    // Upgrade 2026-12-15: 新建对话不再自动关闭空白占位（用户反馈「最多只能出现
    // 三个对话」）。创建的对话累积，手动关闭 + bootBlanksClosed 启动清理负责收尾。
    const blankCloseAllOld = "\t\t\t\tfor (const id of sessSnap.ids ?? []) {\n\t\t\t\t\tconst blankSummary = sessSnap.byId[id];\n\t\t\t\t\tif (!blankSummary || !blankSummary.blank || blankSummary.running || blankSummary.promptAttempted) continue;\n\t\t\t\t\t// A new tab replaces every unused placeholder (including the one the user\n\t\t\t\t\t// is standing on), so the strip never accumulates \"新会话\" tabs/rows.\n\t\t\t\t\tif (gStore?.getRoomForSession?.(id)) continue;\n\t\t\t\t\tstore.closedIds.add(id);\n\t\t\t\t}";
    if (content.includes(blankCloseAllOld)) {
      content = content.replace(blankCloseAllOld, "\t\t\t\t// 2026-12-15（用户反馈：新建对话最多只能出现三个）：新建对话不再自动关闭\n\t\t\t\t// 空白占位——创建的对话像浏览器标签一样累积，由用户手动关闭；跨重启的\n\t\t\t\t// 空白清理由 bootBlanksClosed 启动逻辑负责。");
      if (!DSH_PATCH_VERIFY_ONLY) fs.writeFileSync(filePath, content, 'utf8');
    }
    // Upgrade: hide empty drafts left over from earlier runs (closedIds resets on
    // load), otherwise dozens of "新会话" tabs/rows come back at boot. Injected once.
    if (!content.includes('store.bootBlanksClosed')) {
      const bootEffect = `(0, react.useEffect)(() => {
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
			const tabIds = (0, react.useMemo)(() => {`;
      if (content.includes('const tabIds = (0, react.useMemo)(() => {')) {
        content = content.replace('const tabIds = (0, react.useMemo)(() => {', bootEffect);
        if (!DSH_PATCH_VERIFY_ONLY) fs.writeFileSync(filePath, content, 'utf8');
      }
    }
    // Upgrade 2026-12-17（用户反馈：左侧会话列表与顶部选项卡不是 1:1，新建对话后
    // 选项卡不同步且会“窜”）：把下列修复原地应用到已打补丁的 conversation 包，
    // 与 BROWSER_TASK_TABS_COMPONENT 模板保持一致：
    //   (a) 新会话的临时标签插到最前，侧栏顺序跟随 tab 顺序 → 侧栏首行与 tab 首位同步出现；
    //   (b) tabIds 计算保留在途 optimistic 标签，且不再按“第一个新 session”猜测配对；
    //   (c) resolveOptimisticTab 声明占用真实 session，且只在用户仍等待该标签时才切激活态，
    //       避免快速连点/中途切走时把别的会话“窜”到当前标签。
    const memoAutoPairOld = /\t+if \(!store\.order\.includes\(id\) && !store\.stableKeys\.has\(id\) && store\.optimisticTabs\.size > 0\) \{[\s\S]*?\n\t+if \(!isSidebarVisible\(summary\)\) continue;\n/;
    if (memoAutoPairOld.test(content)) {
      content = content.replace(
        memoAutoPairOld,
        '\t\t\t\t\t\t// Do NOT guess-pair pending optimistic tabs with arbitrary\n' +
        '\t\t\t\t\t\t// newly-seen sessions here. The authoritative 1:1 bind happens in\n' +
        '\t\t\t\t\t\t// resolveOptimisticTab(), called with the exact session id from\n' +
        '\t\t\t\t\t\t// createInWorkspace()\'s promise; guess-pairing could bind a tab to\n' +
        '\t\t\t\t\t\t// an unrelated session and leave highlight/content out of sync ("窜").\n',
      );
      if (!DSH_PATCH_VERIFY_ONLY) fs.writeFileSync(filePath, content, 'utf8');
    }
    if (!content.includes('Keep in-flight "new conversation" optimistic tabs')) {
      const roomPushAnchor = 'validCandidates.push(roomTabId);\n\t\t\t\t}';
      if (content.includes(roomPushAnchor)) {
        content = content.replace(
          roomPushAnchor,
          roomPushAnchor +
            '\n\t\t\t\t// Keep in-flight "new conversation" optimistic tabs in the strip/order\n' +
            '\t\t\t\t// until their real session id arrives. Dropping them here made the new\n' +
            '\t\t\t\t// tab flicker/miss right after clicking 新会话 on the left.\n' +
            '\t\t\t\tfor (const optId of store.optimisticTabs.keys()) {\n' +
            '\t\t\t\t\tif (validSet.has(optId) || store.closedIds.has(optId)) continue;\n' +
            '\t\t\t\t\tvalidSet.add(optId);\n' +
            '\t\t\t\t\tvalidCandidates.push(optId);\n' +
            '\t\t\t\t}',
        );
        if (!DSH_PATCH_VERIFY_ONLY) fs.writeFileSync(filePath, content, 'utf8');
      }
    }
    if (content.includes('store.order.push(tempId);')) {
      content = content.replace(
        'store.order.push(tempId);',
        '// New conversations go to the front of the strip (and, since the sidebar\n' +
        '\t\t\t\t// list mirrors tab order, to the top of the sidebar) so the new tab/row\n' +
        '\t\t\t\t// show up immediately and in the same position.\n' +
        '\t\t\t\tstore.order.unshift(tempId);',
      );
      if (!DSH_PATCH_VERIFY_ONLY) fs.writeFileSync(filePath, content, 'utf8');
    }
    if (!content.includes('claimedOptSessions')) {
      const claimedOldRe = /store\.optimisticTabs\.delete\(firstOptKey\);\s*store\.stableKeys\.set\(realId, firstOptKey\);/;
      if (claimedOldRe.test(content)) {
        content = content.replace(claimedOldRe, (m) =>
          m +
          '\n\t\t\t\t\t\t\t\t// Claim this real session so another pending optimistic tab cannot bind\n' +
          '\t\t\t\t\t\t\t\t// to the same session id (rapid 新会话 clicks).\n' +
          '\t\t\t\t\t\t\t\tstore.claimedOptSessions = store.claimedOptSessions || new Set();\n' +
          '\t\t\t\t\t\t\t\tstore.claimedOptSessions.add(realId);',
        );
        if (!DSH_PATCH_VERIFY_ONLY) fs.writeFileSync(filePath, content, 'utf8');
      }
    }
    const awaitingOldRe = /if \(store\.optimisticActiveId === firstOptKey\) store\.optimisticActiveId = void 0;\s*store\.activeSessionId = realId;/;
    if (awaitingOldRe.test(content)) {
      content = content.replace(
        awaitingOldRe,
        'const wasAwaiting = store.optimisticActiveId === firstOptKey;\n' +
        '\t\t\t\t\t\t\t\tif (wasAwaiting) store.optimisticActiveId = void 0;\n' +
        '\t\t\t\t\t\t\t\t// Only steer the active tab when the user is still waiting on this\n' +
        '\t\t\t\t\t\t\t\t// tab — switching away mid-creation must not steal the highlight back.\n' +
        '\t\t\t\t\t\t\t\tif (wasAwaiting || !store.activeSessionId) store.activeSessionId = realId;',
      );
      if (!DSH_PATCH_VERIFY_ONLY) fs.writeFileSync(filePath, content, 'utf8');
    }
    // Upgrade 2026-12-17（顶部栏新建对话抖动）：新建占位标签在途时，隐藏它即将认领的
    // 新真实会话标签，避免「占位 + 真实」两个同名标签同时渲染导致标签条闪跳。
    if (!content.includes('awaitedByOpt')) {
      const stripClosedAnchor = 'if (archivedSet.has(summary.id) || store.closedIds.has(summary.id)) return false;';
      if (content.includes(stripClosedAnchor)) {
        content = content.replace(
          stripClosedAnchor,
          stripClosedAnchor +
            '\n\t\t\t\t\t// 新建占位标签在途时，抑制它即将认领的新真实会话标签，避免顶部栏闪跳。\n' +
            '\t\t\t\t\tif (!store.stableKeys.has(summary.id) && !(store.claimedOptSessions && store.claimedOptSessions.has(summary.id))) {\n' +
            '\t\t\t\t\t\tlet awaitedByOpt = false;\n' +
            '\t\t\t\t\t\tfor (const optMeta of store.optimisticTabs.values()) {\n' +
            '\t\t\t\t\t\t\tif (optMeta && optMeta.knownIds && optMeta.knownIds.size > 0 && !optMeta.knownIds.has(summary.id)) { awaitedByOpt = true; break; }\n' +
            '\t\t\t\t\t\t}\n' +
            '\t\t\t\t\t\tif (awaitedByOpt) return false;\n' +
            '\t\t\t\t\t}',
        );
        if (!DSH_PATCH_VERIFY_ONLY) fs.writeFileSync(filePath, content, 'utf8');
      }
    }
    // 加固：knownIds 为空（会话列表尚未水合时点新建）不做抑制，避免误隐藏已有会话。
    const awaitedLoopOldC = 'if (optMeta && optMeta.knownIds && !optMeta.knownIds.has(summary.id)) { awaitedByOpt = true; break; }';
    const awaitedLoopNewC = 'if (optMeta && optMeta.knownIds && optMeta.knownIds.size > 0 && !optMeta.knownIds.has(summary.id)) { awaitedByOpt = true; break; }';
    if (content.includes(awaitedLoopOldC)) {
      content = content.split(awaitedLoopOldC).join(awaitedLoopNewC);
      if (!DSH_PATCH_VERIFY_ONLY) fs.writeFileSync(filePath, content, 'utf8');
    }
    markApplied(PATCH_NAME, filePath);
    return;
  }
  const { rep, tracker } = makeDshRep();

  // Repair the old bare primitives identifier written by a previous patch
  // build; alpha.3 bundles name it _deepseek_ai_dsh_client_ui_primitives_client.
  if (content.includes('_deepseek_ai_dsh_client_ui_primitives.')) {
    content = rep(
      content,
      '_deepseek_ai_dsh_client_ui_primitives.',
      '_deepseek_ai_dsh_client_ui_primitives_client.',
      { all: true, label: 'primitives identifier rename (conversation)' },
    );
    if (!DSH_PATCH_VERIFY_ONLY) fs.writeFileSync(filePath, content, 'utf8');
  }

  // 0. HeroFish whale icon: an earlier "Focus Mode" pass stubbed the whale
  // icon out and removed the Preview badge. The user wants the app icon back,
  // so the HeroFish stub rep was removed. Already-patched bundles are handled
  // by the upgrade shim inside the marker gate below, which swaps the null
  // stub back for the upstream HeroFish implementation. The Preview badge
  // stays removed per the original instruction.
  content = rep(content,
    'headline===void 0&&(0,react_jsx_runtime.jsx)(`span`,{className:HeroShell_module_css_default.previewBadge,children:t(`hero.preview`)})',
    '',
  );

  // NOTE: the two legacy CSS steps (appending BROWSER_TAB_CSS_APPEND to the
  // bundle stylesheet text, and injecting browserTab* keys into the bundle's
  // ConversationRoot CSS map) were retired — the dsh-harness-community plugin
  // injects the same stylesheet at runtime (glue.js __LUMINEX_CSS__ assembly)
  // and the injected components now use the literal `wSkVaW_browserTab*`
  // classes instead of referencing the bundle's CSS map. Nothing upstream is
  // touched for tab styling anymore.

  // 1b. Update ConversationMainPanel and DefaultConversationViews so deleting the last tab switches to Home Page in 0ms
  content = rep(content,
    /function ConversationMainPanel\(props\)\{[\s\S]*?\}(?=function ConversationRoot\()/,
    `function ConversationMainPanel(props) {
			const { sessionId, useSession, useSessions, useConversation, renderSlot, renderFactorySlot } = props;
			const store = getDshBrowserTabsStore();
			const storeRev = (0, react.useSyncExternalStore)(store.subscribe, store.getSnapshot, store.getSnapshot);
			const session = useSession((s) => s);
			const conversation = useConversation((s) => s);
			const gStoreForHero = globalThis.__dshGroupHubStore;
			const gRev = (0, react.useSyncExternalStore)(
				gStoreForHero && typeof gStoreForHero.subscribe === "function" ? gStoreForHero.subscribe : (cb) => () => {},
				gStoreForHero && typeof gStoreForHero.getSnapshot === "function" ? gStoreForHero.getSnapshot : () => 0,
				gStoreForHero && typeof gStoreForHero.getSnapshot === "function" ? gStoreForHero.getSnapshot : () => 0
			);
			const groupBlank = typeof globalThis.__dshIsBlankGroupRoom === "function" && globalThis.__dshIsBlankGroupRoom(sessionId, session);
			const shellPhase = session === void 0 || conversation === void 0 ? "blank" : groupBlank ? "blank" : conversationPhase(session, conversation);
			const openState = session?.openState;
			const summaryBlank = useSessions((s) => sessionId === void 0 ? void 0 : s.byId[sessionId]?.blank);
			const isKnownNonBlank = session?.blank === false || summaryBlank === false;
			const parentAvailabilityPending = session?.subagent?.address.mode === "continuable" && session.subagent.parentAvailable === void 0;
			const forceHero = store.noTabsHomeMode || (sessionId !== void 0 && store.closedIds.has(sessionId));
			const settling = !forceHero && sessionId !== void 0 && (shellPhase === "blank" && openState === "loading" && isKnownNonBlank || parentAvailabilityPending);
			const hero = forceHero || sessionId === void 0 || (shellPhase === "blank" && !settling);
			const phase = settling ? "settling" : hero ? "hero" : "active";
			void storeRev;
			void gRev;
			return (0, react_jsx_runtime.jsxs)("div", {
				className: ConversationRoot_module_css_default.root,
				"data-phase": phase,
				children: [renderSlot("conversation.header", {}), renderFactorySlot("conversation.content", {
					variant: "main",
					phase,
					hero
				}, { slots: CONTENT_SLOTS })]
			});
		}`,
  );

  content = rep(content,
    'if(session.blank&&conversationPhase(session,conversation)===`blank`)return null;',
    'if (getDshBrowserTabsStore().noTabsHomeMode || getDshBrowserTabsStore().closedIds.has(session.id) || (session.blank && conversationPhase(session, conversation) === "blank") || (typeof globalThis.__dshIsBlankGroupRoom === "function" && globalThis.__dshIsBlankGroupRoom(session.id, session))) return null;',
  );

  // 2. Replace BrowserTaskTabsBar and ConversationHeader
  content = rep(content,
    /function ConversationHeader\(\{sessionId,useSession,useConversation,renderSlot\}\)\{[\s\S]*?\}(?=const DEFAULT_VIEW_ID=)/,
    `${BROWSER_TASK_TABS_COMPONENT.trimEnd()}\n`,
  );

  // 3. Ensure ConversationSessionHeader does not duplicate BrowserTaskTabsBar (since ConversationHeader now renders it persistently) and preserves useContextMenu prop
  content = rep(content,
    /function ConversationSessionHeader\(\{sessionId,hideChrome,useSessions,useConversationViews,useStore,renderSlot,renderFactorySlot,open,useContextMenu,selectView,setPinned,t,useEntryPins,useEntryActions\}\)\{const\{getTriggerProps\}=useContextMenu\(\);/,
    'function ConversationSessionHeader({ sessionId, hideChrome, useSessions, useConversationViews, useStore, renderSlot, renderFactorySlot, open, createNewTab, closeTab, renameTab, tWorkspace, selectView, setPinned, t, useEntryPins, useEntryActions, useContextMenu }) {\n\t\t\tconst { getTriggerProps } = typeof useContextMenu === "function" ? useContextMenu() : { getTriggerProps: () => ({}) };',
  );

  // Upstream alignment: the title cluster must NOT be pinned. Upstream's CSS
  // gives it `flex:1`, so the header utilities / corner (☰ ⋯ ⧉) sit at the
  // header's right edge exactly like the official layout; an inline
  // `style:{flex:"0 1 auto"}` glued them right after the title.
  content = rep(content,
    /className:ConversationRoot_module_css_default\.titleCluster,children:\[/,
    `className: ConversationRoot_module_css_default.titleCluster,
					children: [`,
  );

  // 4. Clean up selectWorkspace tab order replacement
  content = rep(content,
    /(\t*const idx = browserTabOrderMemory\.indexOf\(sessionId\);\n\t*if \(idx !== -1\) browserTabOrderMemory\[idx\] = nextId;\n)+/g,
    '\t\t\t\t\t\t\tconst idx = browserTabOrderMemory.indexOf(sessionId);\n\t\t\t\t\t\t\tif (idx !== -1) browserTabOrderMemory[idx] = nextId;\n',
    { optional: true, label: 'dedupe browserTabOrderMemory lines (defensive; nothing to dedupe on a fresh bundle)' },
  );

  if (!content.includes('const idx = browserTabOrderMemory.indexOf(sessionId);')) {
    content = rep(content,
      'props.onWorkspaceSelected(workspaceId,moveDraft).catch(',
      'props.onWorkspaceSelected(workspaceId,(nextId)=>{if(sessionId!==void 0&&nextId!==sessionId){const idx = browserTabOrderMemory.indexOf(sessionId);if(idx!==-1)browserTabOrderMemory[idx]=nextId}return moveDraft(nextId)}).catch(',
    );
  }

  // 5. Update registerHeader and registerSessionHeader in apply(ctx)
  content = rep(content,
    /(?:\t\t\tconst tWorkspace = ctx\.locale\.bind\("workspace"\);[\s\S]*?)?const registerHeader=\(\)=>slots\.register\(\{name:`conversation\.header`[\s\S]*?\},ConversationSessionHeader\);/,
    `\t\t\tconst tWorkspace = ctx.locale.bind("workspace");
			const createNewTab = (currentSessionId, options = {}) => {
				const store = getDshBrowserTabsStore();
				const gStore = globalThis.__dshGroupHubStore;
				const wsSnap = ctx.get("workspaces")?.list?.getSnapshot?.();
				const sessSnap = sessions.list.getSnapshot();
				const archivedSet = new Set(wsSnap?.archivedSessionIds ?? []);
				const targetRoomId = options?.roomId || null;
				const customTabTitle = options?.title || "";
				if (!targetRoomId) {
					gStore?.leaveGroupRoom?.();
				}
				if (store.noTabsHomeMode) {
					const standbyId = store.homeStandbySessionId ?? currentSessionId;
					const standbySummary = standbyId ? sessSnap.byId[standbyId] : void 0;
					const standbyRoom = standbyId ? gStore?.getRoomForSession?.(standbyId) : null;
					for (const id of sessSnap.ids ?? []) {
						if (!store.order.includes(id) && sessSnap.byId[id]?.blank) {
							store.closedIds.add(id);
						}
					}
					store.noTabsHomeMode = false;
					store.homeStandbySessionId = void 0;
					store.awaitingStandbySession = false;
					if (standbyId && standbySummary && standbySummary.blank && !standbyRoom && !archivedSet.has(standbyId)) {
						store.closedIds.delete(standbyId);
						if (!store.order.includes(standbyId)) store.order.push(standbyId);
						if (customTabTitle) {
							store.customTitles.set(standbyId, customTabTitle);
						}
						if (targetRoomId && gStore?.bindSessionToRoom) {
							gStore.bindSessionToRoom(standbyId, targetRoomId);
						}
						store.optimisticActiveId = void 0;
						store.emit(true);
						workspaceNavigation.openSession(standbyId);
						return standbyId;
					}
				}
				// 2026-12-15（用户反馈：新建对话最多只能出现三个）：新建对话不再自动关闭
				// 空白占位——创建的对话像浏览器标签一样累积，由用户手动关闭；跨重启的
				// 空白清理由 bootBlanksClosed 启动逻辑负责。
				store.noTabsHomeMode = false;
				store.homeStandbySessionId = void 0;
				store.awaitingStandbySession = false;
				const tempId = "__opt_tab_" + (++store.seq);
				store.optimisticTabs.set(tempId, {
					id: tempId,
					title: customTabTitle || tWorkspace("session.new"),
					roomId: targetRoomId,
					knownIds: new Set(sessSnap.ids ?? []),
					createdAt: Date.now()
				});
				if (customTabTitle) {
					store.customTitles.set(tempId, customTabTitle);
				}
				if (targetRoomId && gStore?.bindSessionToRoom) {
					gStore.bindSessionToRoom(tempId, targetRoomId);
				}
				// 群组创建：占位标签不进标签条——房间标签由 enterGroupRoom 追加在队尾，
				// 占位进队首会让同名标签一前一后闪现再消失（顶部栏抖动，2026-12-17）。
				// New conversations go to the front of the strip — and, since the sidebar
				// list mirrors tab order, to the top of the sidebar too — so the new tab
				// and its sidebar row both show up immediately and in the same position.
				if (!targetRoomId) {
					store.order.unshift(tempId);
				}
				store.optimisticActiveId = tempId;
				store.emit(true);
				const fallbackWsId = options?.workspaceId || wsSnap?.items?.[0]?.workspaceId;
				// __fromCreateNewTab marks the hop so the patched navigation.startSession
				// (which otherwise redirects into createNewTab) does not call us back:
				// without it createNewTab -> startSession -> createNewTab recursed until
				// "Maximum call stack size exceeded" and killed the tab bar.
				globalThis.__dshCreatingNewTab = true;
				try {
					workspaceNavigation.startSession(fallbackWsId, { reuseBlank: false, __fromCreateNewTab: true });
				} finally {
					globalThis.__dshCreatingNewTab = false;
				}
				return tempId;
			};
			globalThis.__dshCreateNewTab = createNewTab;
			const closeTab = (targetId, currentTabIds, activeSessionId) => {
				const store = getDshBrowserTabsStore();
				const gStore = globalThis.__dshGroupHubStore;
				gStore?.unbindSession?.(targetId);
				const visibleIds = Array.isArray(currentTabIds) ? [...currentTabIds] : [...store.order];
				const closedIdx = visibleIds.indexOf(targetId);
				const remaining = visibleIds.filter((id) => id !== targetId);
				const orderIdx = store.order.indexOf(targetId);
				if (orderIdx !== -1) store.order.splice(orderIdx, 1);

				const sessSnap = sessions.list.getSnapshot();
				const wsSnap = ctx.get("workspaces")?.list?.getSnapshot?.();
				const archivedSet = new Set(wsSnap?.archivedSessionIds ?? []);

				if (store.optimisticTabs.has(targetId)) {
					store.optimisticTabs.delete(targetId);
					if (store.optimisticActiveId === targetId) store.optimisticActiveId = void 0;
					if (remaining.length === 0) {
						gStore?.leaveGroupRoom?.();
						store.order.length = 0;
						store.optimisticTabs.clear();
						store.noTabsHomeMode = true;
						const standbyId = (sessSnap.ids ?? []).find((id) => !archivedSet.has(id) && sessSnap.byId[id]?.blank && !sessSnap.byId[id]?.running && !sessSnap.byId[id]?.promptAttempted && !gStore?.getRoomForSession?.(id));
						for (const id of sessSnap.ids ?? []) {
							if (id !== standbyId) store.closedIds.add(id);
						}
						if (standbyId) {
							store.closedIds.delete(standbyId);
							store.homeStandbySessionId = standbyId;
							store.awaitingStandbySession = false;
							workspaceNavigation.openSession(standbyId);
						} else {
							store.homeStandbySessionId = void 0;
							store.awaitingStandbySession = true;
							workspaceNavigation.startSession();
						}
					}
					store.emit(true);
					return;
				}

				const summary = sessSnap.byId[targetId];

				if (remaining.length === 0) {
					gStore?.leaveGroupRoom?.();
					store.order.length = 0;
					store.optimisticTabs.clear();
					store.optimisticActiveId = void 0;
					store.customTitles.delete(targetId);
					for (const id of sessSnap.ids ?? []) {
						if (id !== targetId) store.closedIds.add(id);
					}
					if (summary?.blank && !summary?.running && !summary?.promptAttempted) {
						store.closedIds.delete(targetId);
						store.noTabsHomeMode = true;
						store.homeStandbySessionId = targetId;
						store.awaitingStandbySession = false;
						try {
							inputHub.shell(targetId)?.setDraft("");
						} catch (_e) {}
						if (activeSessionId !== targetId) {
							workspaceNavigation.openSession(targetId);
						}
						store.emit(true);
						return;
					}
					store.closedIds.add(targetId);
					store.noTabsHomeMode = true;
					store.homeStandbySessionId = void 0;
					store.awaitingStandbySession = true;
					store.emit(true);
					workspaceNavigation.startSession();
					// 关闭会话标签 = 归档该会话：侧栏行与标签同步消失，保持 1:1；
					// 归档可在「视图选项 → 全部对话（显示已归档）」中恢复。
					try {
						Promise.resolve(workspaceNavigation.archiveSession(targetId, { stopActivity: true })).catch(() => {});
					} catch (_e) {}
					return;
				}

				store.closedIds.add(targetId);
				if (activeSessionId === targetId || store.optimisticActiveId === targetId) {
					const nextActive = remaining[Math.min(Math.max(0, closedIdx), remaining.length - 1)];
					store.optimisticActiveId = void 0;
					if (nextActive && !store.optimisticTabs.has(nextActive)) {
						gStore?.syncActiveTabSession?.(nextActive);
						workspaceNavigation.openSession(nextActive);
					}
				}
				store.emit(true);
				// 关闭会话标签 = 归档该会话：侧栏行与标签同步消失，保持 1:1；
				// 归档可在「视图选项 → 全部对话（显示已归档）」中恢复。
				try {
					Promise.resolve(workspaceNavigation.archiveSession(targetId, { stopActivity: true })).catch(() => {});
				} catch (_e) {}
			};
			const renameTab = (targetId, newTitle) => {
				const trimmed = (newTitle ?? "").trim();
				if (!trimmed) return;
				const store = getDshBrowserTabsStore();
				store.setCustomTitle(targetId, trimmed);
				if (store.optimisticTabs.has(targetId)) return;
				sessions.using(targetId, { source: "workspaceOperation" }, (reference) => reference.binding.session.rename(trimmed)).catch((err) => {
					console.warn("tab rename failed:", err);
				});
			};
			const registerHeader = () => slots.register({
				name: "conversation.header",
				locale: NS,
				children: {
					"conversation.header.leading": {
						kind: "single",
						scope: "root"
					},
					"conversation.session.header": {
						kind: "single",
						scope: "session"
					}
				},
				inject: () => ({
					tWorkspace,
					open: (id) => {
						const store = getDshBrowserTabsStore();
						store.noTabsHomeMode = false;
						store.optimisticActiveId = void 0;
						store.emit(true);
						globalThis.__dshGroupHubStore?.syncActiveTabSession?.(id);
						workspaceNavigation.openSession(id);
					},
					createNewTab,
					closeTab,
					renameTab
				})
			}, ConversationHeader);
			const registerSessionHeader = () => slots.register({
				name: "conversation.session.header",
				locale: NS,
				children: {
					"conversation.session.header.lineage": {
						kind: "single",
						scope: "session"
					},
					"conversation.session.header.actions": {
						kind: "list",
						scope: "session"
					},
					"conversation.session.header.utilities": {
						kind: "list",
						scope: "session"
					},
					"conversation.session.header.corner": {
						kind: "single",
						scope: "session"
					},
					"conversation.session.header.views.actions": {
						kind: "list",
						scope: "root"
					}
				},
				store: conversationStore,
				inject: (sessionId, actions) => ({
					hooks: {
						conversationViews,
						entryPins: viewPins.unpinned,
						entryActions: viewActions
					},
					tWorkspace,
					setPinned: viewPins.setPinned,
					open: (id) => {
						const store = getDshBrowserTabsStore();
						store.noTabsHomeMode = false;
						store.optimisticActiveId = void 0;
						store.emit(true);
						globalThis.__dshGroupHubStore?.syncActiveTabSession?.(id);
						workspaceNavigation.openSession(id);
					},
					createNewTab,
					closeTab,
					renameTab,
					selectView: (view) => {
						activateView(sessionId, view);
						actions.setView(view);
					}
				})
			}, ConversationSessionHeader);`,
  );

  // 6. Hook composer submit so sending a message on Home Page immediately exits noTabsHomeMode in 0ms and exposes composer draft helper
  content = rep(content,
    /const shell=inputHub\.shell\(sessionId\);const inputTriggers=inputHub\.inputTriggers\(sessionId\);/,
    `const rawShell = inputHub.shell(sessionId);
					globalThis.__dshAppendComposerDraft = (text) => {
						try {
							const cur = rawShell.getSnapshot?.()?.draft ?? "";
							rawShell.setDraft((cur ? cur.trimEnd() + " " : "") + text);
						} catch (_e) {}
					};
					const shell = new Proxy(rawShell, {
						get(target, prop, receiver) {
							if (prop === "submit") {
								return (...args) => {
									getDshBrowserTabsStore().notifyPromptSent(sessionId);
									const gStore = globalThis.__dshGroupHubStore;
									const boundRoomId = gStore?.getRoomForSession?.(sessionId) || (gStore?.activeRoomMode ? gStore?.activeRoomId : null);
									if (boundRoomId) {
										const rm = (gStore.rooms || []).find((r) => r.id === boundRoomId);
										if (rm && sessionId) {
											getDshBrowserTabsStore().setCustomTitle(sessionId, rm.name);
										}
										if (rm && gStore.busyAgentIds) {
											(rm.agentIds || []).forEach((id) => gStore.busyAgentIds.add(id));
											gStore.emit?.();
											setTimeout(() => {
												(rm.agentIds || []).forEach((id) => gStore.busyAgentIds.delete(id));
												gStore.emit?.();
											}, 8000);
										}
									}
									return target.submit(...args);
								};
							}
							const val = Reflect.get(target, prop, receiver);
							return typeof val === "function" ? val.bind(target) : val;
						}
					});
					const inputTriggers = inputHub.inputTriggers(sessionId);`,
  );

  // 7. Inject SshHeroConnectedLine in HeroShell (and keep above-composer clean when in Group Room mode since Group Identity is pinned at the top below tabs)
  content = rep(content,
    /function HeroShell\(\{[^}]+\}\)\{[\s\S]*?\}(?=function ConversationSessionView\()/,
    `function HeroShell({ t, renderSlot, sessionId, children }) {
			const [hovering, setHovering] = (0, react.useState)(false);
			const gStore = globalThis.__dshGroupHubStore;
			const gRev = (0, react.useSyncExternalStore)(
				(cb) => gStore?.subscribe ? gStore.subscribe(cb) : () => {},
				() => gStore?.getSnapshot ? gStore.getSnapshot() : 0
			);
			const tabStore = getDshBrowserTabsStore();
			// No tab-store subscription: selection.set (session switch) and gStore emit
			// (room switch / blank-state change) already re-render this component; the
			// voided tabRev re-rendered the hero on every tab emit for nothing.
			void gRev;
			const effectiveSid = tabStore.optimisticActiveId || sessionId;
			const boundRoomId = effectiveSid && gStore?.getRoomForSession
				? gStore.getRoomForSession(effectiveSid)
				: (gStore?.activeRoomMode ? gStore?.activeRoomId : null);
			const isGroupMode = Boolean(boundRoomId);
			return (0, react_jsx_runtime.jsxs)("div", {
				className: HeroShell_module_css_default.root,
				children: [(!isGroupMode || (isGroupMode && typeof globalThis.__dshIsBlankGroupRoom === "function" && globalThis.__dshIsBlankGroupRoom(effectiveSid))) && (0, react_jsx_runtime.jsxs)("div", {
					className: HeroShell_module_css_default.stack,
					children: [
						(0, react_jsx_runtime.jsx)(SshHeroConnectedLine, { sessionId }),
						(0, react_jsx_runtime.jsxs)("div", {
							className: HeroShell_module_css_default.headline,
							children: [(0, react_jsx_runtime.jsx)("span", {
								className: HeroShell_module_css_default.fishHitbox,
								onPointerEnter: (event) => {
									if (event.pointerType !== "touch" && window.matchMedia("(hover: hover) and (prefers-reduced-motion: no-preference)").matches) setHovering(true);
								},
								onPointerLeave: () => {
									setHovering(false);
								},
								children: renderSlot("conversation.hero.brand.mark", {
									size: 34,
									className: HeroShell_module_css_default.fish
								}, { fallback: (0, react_jsx_runtime.jsx)(HeroFish, { hovering }) })
							}), (0, react_jsx_runtime.jsxs)("span", {
								className: HeroShell_module_css_default.titleGroup,
								children: [(0, react_jsx_runtime.jsx)("span", {
									children: t("hero.headline")
								})]
							})]
						}),
						(0, react_jsx_runtime.jsx)("div", { className: HeroShell_module_css_default.body })
					]
				}), children]
			});
		}`,
  );

  content = rep(content,
    /hero&&\(0,react_jsx_runtime\.jsx\)\(HeroShell,\{t,renderSlot,headline:props\.headline\}\),/,
    `hero && (0, react_jsx_runtime.jsx)(HeroShell, {\n\t\t\t\t\t\tt,\n\t\t\t\t\t\trenderSlot,\n\t\t\t\t\t\tsessionId\n\t\t\t\t\t}),`,
  );

  // 8. Inject DshGroupRoomNativeBar pinned at the top of the message area (directly below browser tabs) and SshServerTelemetryDrawer inside ConversationContent body
  const groupRoomNativeBarCode = `		function DshGroupRoomNativeBar({ sessionId }) {
			const gStore = globalThis.__dshGroupHubStore;
			// gStore subscription drives the bar (rooms/agents/activeRoom changes);
			// the voided tabRev was redundant — session switches re-render via
			// selection props, room-tab switches via gStore emit.
			const gRev = (0, react.useSyncExternalStore)(
				(cb) => gStore?.subscribe ? gStore.subscribe(cb) : () => {},
				() => gStore?.getSnapshot ? gStore.getSnapshot() : 0
			);
			const tabStore = getDshBrowserTabsStore();
			void gRev;
			const [editingName, setEditingName] = (0, react.useState)(false);
			const [nameDraft, setNameDraft] = (0, react.useState)("");
			const [barCollapsed, setBarCollapsed] = (0, react.useState)(true);
			const [showTeaming, setShowTeaming] = (0, react.useState)(false);
			const [showSyncFeed, setShowSyncFeed] = (0, react.useState)(false);
			const [teamJoin, setTeamJoin] = (0, react.useState)({
				peerUrl: "",
				inviteCode: "",
				agentName: ""
			});
			const [teamNotice, setTeamNotice] = (0, react.useState)("");
			const fileInputRef = (0, react.useRef)(null);

			const toggleBarCollapsed = () => {
				setBarCollapsed((prev) => !prev);
			};

			const effectiveSid = tabStore.optimisticActiveId || sessionId;
			const boundRoomId = gStore
				? ((effectiveSid && gStore.getRoomForSession ? gStore.getRoomForSession(effectiveSid) : null)
					|| (gStore.activeRoomMode ? gStore.activeRoomId : null))
				: null;

			(0, react.useEffect)(() => {
				if (gStore && boundRoomId && typeof gStore.syncServerActiveRoom === "function") {
					gStore.syncServerActiveRoom(boundRoomId);
				}
			}, [gStore, boundRoomId]);

			if (!gStore) return null;
			if (!boundRoomId) return null;
			const rooms = gStore.rooms || [];
			const agents = gStore.agents || [];
			const connectors = gStore.connectors || [];
			const activeRoom = rooms.find((r) => r.id === boundRoomId);
			if (!activeRoom) return null;

			const commitRoomRename = async (rawVal) => {
				setEditingName(false);
				const trimmed = (rawVal ?? "").trim();
				if (!trimmed || trimmed === activeRoom.name) return;
				await gStore.renameRoom?.(activeRoom.id, trimmed, sessionId);
			};

			const handleAvatarFileChange = async (e) => {
				const file = e.target.files?.[0];
				e.target.value = "";
				if (!file) return;
				await gStore.uploadRoomAvatarFile?.(activeRoom.id, file);
			};

			const getLatestRoom = () => (gStore.rooms || []).find((r) => r.id === activeRoom.id) || activeRoom;

			const toggleRoomAgentInBar = (ag) => {
				const latest = getLatestRoom();
				const curIds = latest.agentIds || [];
				const exists = curIds.includes(ag.id);
				const nextIds = exists ? curIds.filter((id) => id !== ag.id) : [...curIds, ag.id];
				if (typeof gStore.patchRoomOptimistic === "function") {
					gStore.patchRoomOptimistic(latest.id, { agentIds: nextIds });
				}
				if (!exists) {
					globalThis.__dshAppendComposerDraft?.(\`@\${ag.handle} \`);
				}
			};

			const toggleRoomConnectorInBar = (conn) => {
				const latest = getLatestRoom();
				const curIds = latest.connectorIds || [];
				const exists = curIds.includes(conn.id);
				const nextIds = exists ? curIds.filter((id) => id !== conn.id) : [...curIds, conn.id];
				if (typeof gStore.patchRoomOptimistic === "function") {
					gStore.patchRoomOptimistic(latest.id, { connectorIds: nextIds });
				}
			};

			const updateMode = (collaborationMode) => {
				const latest = getLatestRoom();
				if (latest.collaborationMode === collaborationMode) return;
				if (typeof gStore.patchRoomOptimistic === "function") {
					gStore.patchRoomOptimistic(latest.id, { collaborationMode });
				}
			};

			const handleJoinPeerDsh = async () => {
				const code = teamJoin.inviteCode.trim() || activeRoom.inviteCode;
				const resp = await fetch("/api/superagent-groups/federation/join", {
					method: "POST",
					headers: { "content-type": "application/json" },
					body: JSON.stringify({
						inviteCode: code,
						agentName: teamJoin.agentName.trim() || "队友 DSH 协同节点",
						accountLabel: "跨 DSH 组队节点",
						remoteBridgeUrl: teamJoin.peerUrl.trim()
					})
				});
				const data = await resp.json();
				if (data.ok) {
					gStore.updateFromApi({ ok: true, agents: data.agents || [], rooms: data.rooms || [] });
					setTeamJoin({ peerUrl: "", inviteCode: "", agentName: "" });
					setTeamNotice(\`已成功将队友 DSH 节点「\${data.agent?.name}」(@\${data.agent?.handle}) 组队接入本群！\`);
				} else {
					setTeamNotice(data.error || "组队接入失败，请检查邀请码。");
				}
			};

			const copyTeamInvite = () => {
				const origin = typeof window !== "undefined" ? window.location.origin : "";
				const text = \`DSH 组队地址: \${origin} | 群组邀请码: \${activeRoom.inviteCode}\`;
				try {
					navigator.clipboard?.writeText(text);
					setTeamNotice(\`已复制组队口令：\${text}\`);
				} catch (_e) {
					setTeamNotice(\`组队口令：\${text}\`);
				}
			};

			const modeOptions = [
				{
					id: "auto_relay",
					label: "自动接力",
					tipTitle: "自动接力协同模式 (Auto Relay)",
					tipDesc: "群内消息由主责 Agent 先行响应，并根据任务上下文自动接力流转给下一位专精 Agent 深入处理（如主控架构师 -> 红队渗透专家 -> SRE 运维专家）。"
				},
				{
					id: "smart_mention",
					label: "@点名路由",
					tipTitle: "@点名精准路由模式 (Smart Mention)",
					tipDesc: "仅当消息中通过 @handle 明确点名对应 Agent 或外部群机器人时才触发其响应，适合精细化点对点调度。"
				},
				{
					id: "all_broadcast",
					label: "全员会诊",
					tipTitle: "全员会诊并发模式 (All Broadcast)",
					tipDesc: "群内所有已启用的跨账户 Agent 同时收到消息并从各自专业领域（架构、安全、运维等）并行输出会诊意见。"
				}
			];
			const activeModeLabel = (modeOptions.find((m) => m.id === activeRoom.collaborationMode) || modeOptions[0]).label;

			return (0, react_jsx_runtime.jsxs)("div", {
				"data-testid": "dsh-group-room-native-bar",
				"data-collapsed": barCollapsed ? "true" : "false",
				style: {
					flex: "none",
					width: "100%",
					maxWidth: "100%",
					pointerEvents: "auto",
					boxSizing: "border-box",
					padding: "10px 16px",
					borderRadius: 14,
					border: "1px solid var(--dsw-alias-border-l3, rgba(128,128,128,0.18))",
					background: "var(--dsw-alias-bg-layer-2, var(--dsw-alias-bg-layer-1, #ffffff))",
					boxShadow: "0 6px 20px -6px rgba(0,0,0,0.09)",
					display: "flex",
					flexDirection: "column",
					gap: barCollapsed ? 0 : 8,
					zIndex: 8
				},
				children: [
					(0, react_jsx_runtime.jsx)("input", {
						ref: fileInputRef,
						type: "file",
						accept: "image/*",
						"data-testid": "group-room-avatar-file-input",
						style: { display: "none" },
						onChange: handleAvatarFileChange
					}),
					(0, react_jsx_runtime.jsxs)("div", {
						"data-testid": "group-room-identity-row",
						style: {
							display: "flex",
							alignItems: "center",
							justifyContent: "space-between",
							gap: 10,
							minHeight: 32,
							flexWrap: "wrap"
						},
						children: [
							(0, react_jsx_runtime.jsxs)("div", {
								style: { display: "flex", alignItems: "center", gap: 10, minWidth: 0, flex: "1 1 220px" },
								children: [
									(0, react_jsx_runtime.jsx)("div", {
										"data-testid": "group-room-avatar",
										"data-dsh-tip-title": \`群组头像 · \${activeRoom.name}\`,
										"data-dsh-tip": "双击打开本地资源管理器选择图片更换群头像，系统将自动等比例缩放至高清合适尺寸。",
										"data-dsh-tip-tag": "",
										title: "双击打开资源管理器更换群组头像（自动等比例缩放到合适尺寸）",
										onDoubleClick: (e) => {
											e.stopPropagation();
											fileInputRef.current?.click();
										},
										style: {
											width: 32,
											height: 32,
											borderRadius: 8,
											border: "none",
											background: "var(--dsw-alias-interactive-bg-hover, rgba(128,128,128,0.12))",
											display: "inline-flex",
											alignItems: "center",
											justifyContent: "center",
											overflow: "hidden",
											cursor: "pointer",
											flexShrink: 0,
											userSelect: "none",
											boxSizing: "border-box",
											boxShadow: "none"
										},
										children: activeRoom.avatarUrl ? (0, react_jsx_runtime.jsx)("img", {
											src: activeRoom.avatarUrl,
											alt: activeRoom.name,
											style: {
												maxWidth: "100%",
												maxHeight: "100%",
												width: "auto",
												height: "auto",
												objectFit: "contain",
												display: "block"
											}
										}) : (0, react_jsx_runtime.jsx)("span", {
											style: {
												fontSize: 13,
												fontWeight: 650,
												lineHeight: 1,
												color: "var(--dsw-alias-label-primary, #1F2329)"
											},
											children: (activeRoom.name || "群").trim().slice(0, 1)
										})
									}),
									editingName ? (0, react_jsx_runtime.jsx)("input", {
										type: "text",
										"data-testid": "group-room-title-input",
										className: "dsh-ghub-input",
										autoFocus: true,
										style: { width: 260, height: 30, fontSize: 14, fontWeight: 600 },
										value: nameDraft,
										onFocus: (e) => e.currentTarget.select(),
										onChange: (e) => setNameDraft(e.target.value),
										onKeyDown: (e) => {
											if (e.key === "Enter") {
												e.preventDefault();
												commitRoomRename(nameDraft);
											} else if (e.key === "Escape") {
												e.preventDefault();
												setEditingName(false);
											}
										},
										onBlur: () => commitRoomRename(nameDraft)
									}) : (0, react_jsx_runtime.jsx)("strong", {
										"data-testid": "group-room-title",
										"data-dsh-tip-title": \`群组名称 · \${activeRoom.name}\`,
										"data-dsh-tip": \`当前群组说明：\${activeRoom.description || "多账户 Agent 与外部群机器人协同群"}。双击群名可直接在线修改并同步更新标签页标题。\`,
										"data-dsh-tip-tag": "",
										title: "双击修改群组名称",
										onDoubleClick: (e) => {
											e.stopPropagation();
											setNameDraft(activeRoom.name);
											setEditingName(true);
										},
										style: {
											fontSize: 15,
											fontWeight: 650,
											lineHeight: "22px",
											color: "var(--dsw-alias-label-primary)",
											cursor: "pointer",
											userSelect: "none",
											overflow: "hidden",
											textOverflow: "ellipsis",
											whiteSpace: "nowrap"
										},
										children: activeRoom.name
									}),
									!barCollapsed && (0, react_jsx_runtime.jsx)("span", {
										style: { fontSize: 11.5, lineHeight: "22px", color: "var(--dsw-alias-label-tertiary)", whiteSpace: "nowrap" },
										children: "双击头像换图 · 双击群名改名"
									})
								]
							}),
							(0, react_jsx_runtime.jsxs)("div", {
								style: { display: "flex", alignItems: "center", gap: 8, flexShrink: 0, marginLeft: "auto" },
								children: [
									barCollapsed && (0, react_jsx_runtime.jsx)("span", {
										"data-testid": "group-room-collapsed-summary",
										style: {
											fontSize: 12,
											lineHeight: "20px",
											color: "var(--dsw-alias-label-tertiary)",
											whiteSpace: "nowrap"
										},
										children: \`\${(activeRoom.agentIds || []).length}A·\${(activeRoom.connectorIds || []).length}B · \${activeModeLabel}\`
									}),
									(0, react_jsx_runtime.jsxs)("button", {
										type: "button",
										className: "dsh-ghub-btn dsh-group-bar-ctrl",
										"data-testid": "group-room-bar-collapse-toggle",
										"aria-expanded": !barCollapsed,
										"data-active": "false",
										"data-dsh-tip-title": barCollapsed ? "展开群组工具栏" : "折叠群组工具栏",
										"data-dsh-tip": barCollapsed ? "展开成员芯片、协同模式与组队/群设置按钮" : "折叠群组工具栏，为对话内容留出更大垂直视野",
										"data-dsh-tip-tag": "",
										title: barCollapsed ? "展开群组工具栏" : "收起群组工具栏",
										onClick: toggleBarCollapsed,
										style: { gap: 4 },
										children: [
											(0, react_jsx_runtime.jsx)("svg", {
												width: 12,
												height: 12,
												viewBox: "0 0 12 12",
												fill: "none",
												"aria-hidden": "true",
												style: {
													transform: barCollapsed ? "rotate(180deg)" : "rotate(0deg)",
													transition: "transform .16s ease",
													flexShrink: 0
												},
												children: (0, react_jsx_runtime.jsx)("path", {
													d: "M2.5 7.5L6 4L9.5 7.5",
													stroke: "currentColor",
													strokeWidth: 1.5,
													strokeLinecap: "round",
													strokeLinejoin: "round"
												})
											}),
											(0, react_jsx_runtime.jsx)("span", {
												children: barCollapsed ? "展开" : "收起"
											})
										]
									})
								]
							})
						]
					}),
					!barCollapsed && (0, react_jsx_runtime.jsxs)("div", {
						"data-testid": "group-room-settings-row",
						style: {
							display: "flex",
							flexDirection: "column",
							gap: 6,
							width: "100%",
							minWidth: 0
						},
						children: [
							(0, react_jsx_runtime.jsxs)("div", {
								"data-testid": "group-room-members-row",
								style: {
									display: "flex",
									alignItems: "center",
									flexWrap: "wrap",
									gap: 6,
									width: "100%",
									minWidth: 0
								},
								children: [
									agents.map((ag) => {
										const inRoom = (activeRoom.agentIds || []).includes(ag.id);
										const agStatus = gStore.resolveRoomMemberStatus ? gStore.resolveRoomMemberStatus("agent", ag, activeRoom) : "活跃";
										const specialtyText = Array.isArray(ag.specialties) && ag.specialties.length > 0
											? \`专精领域：\${ag.specialties.join(" / ")}。\`
											: "";
										const roleText = ag.systemPrompt ? \`职责设定：\${ag.systemPrompt}\` : "";
										return (0, react_jsx_runtime.jsx)("button", {
											type: "button",
											className: "dsh-ghub-btn dsh-group-bar-ctrl",
											"data-testid": \`native-mention-chip-\${ag.handle}\`,
											"data-active": inRoom ? "true" : "false",
											"aria-pressed": inRoom,
											"data-dsh-tip-member": "true",
											"data-dsh-tip-title": \`@\${ag.handle} \${ag.name}（\${agStatus}）\`,
											"data-dsh-tip": \`来源：群组（\${activeRoom.name}） · 节点：\${ag.accountLabel || "跨账户节点"} · 模型：\${ag.model || "DeepSeek"}\\n\${specialtyText}\${roleText ? (specialtyText ? "\\n" : "") + roleText : ""}\\n\${inRoom ? "当前已在本群启用：点击可切换该 Agent 在本群的启用状态。" : "当前未在本群启用：点击启用该 Agent 加入本群协同，并在输入框插入 @" + ag.handle + " 点名指令。"}\`,
											"data-dsh-tip-tag": "点击启用 · 来源：群组",
											title: \`@\${ag.handle} \${ag.name} (\${agStatus}) — 点击启用 · 来源：群组\`,
											onClick: () => toggleRoomAgentInBar(ag),
											children: \`@\${ag.handle} \${ag.name}\`
										}, ag.id);
									}),
									connectors.map((conn) => {
										const inRoom = (activeRoom.connectorIds || []).includes(conn.id);
										const botStatus = gStore.resolveRoomMemberStatus ? gStore.resolveRoomMemberStatus("bot", conn, activeRoom) : "活跃";
										const cleanBotName = String(conn.name || "Bot").replace(/\\s*\\([^)]*\\)\\s*$/g, "").trim();
										return (0, react_jsx_runtime.jsx)("button", {
											type: "button",
											className: "dsh-ghub-btn dsh-group-bar-ctrl",
											"data-testid": \`native-bot-chip-\${conn.id}\`,
											"data-active": inRoom ? "true" : "false",
											"aria-pressed": inRoom,
											"data-dsh-tip-member": "true",
											"data-dsh-tip-title": \`Bot · \${cleanBotName}（\${botStatus}）\`,
											"data-dsh-tip": \`来源：群组（\${activeRoom.name}） · 协议：\${conn.productName || conn.platform || "Webhook"}\\nWebhook 路由：/api/superagent-connectors/\${conn.id}/webhook\\n\${inRoom ? "当前已在本群启用：点击可切换该 Bot 在本群的启用状态。" : "当前未在本群启用：点击启用该 Bot 接入本群实时双向消息投递。"}\`,
											"data-dsh-tip-tag": "点击启用 · 来源：群组",
											title: \`\${cleanBotName} (\${botStatus}) — 点击启用 · 来源：群组\`,
											onClick: () => toggleRoomConnectorInBar(conn),
											children: cleanBotName
										}, conn.id);
									})
								]
							}),
							(0, react_jsx_runtime.jsxs)("div", {
								"data-testid": "group-room-actions-row",
								style: {
									display: "flex",
									alignItems: "center",
									justifyContent: "space-between",
									flexWrap: "wrap",
									rowGap: 6,
									columnGap: 8,
									width: "100%",
									minWidth: 0
								},
								children: [
									(0, react_jsx_runtime.jsx)("div", {
										style: { display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" },
										children: modeOptions.map((m) => {
											const isModeActive = activeRoom.collaborationMode === m.id;
											return (0, react_jsx_runtime.jsx)("button", {
												type: "button",
												className: "dsh-ghub-btn dsh-group-bar-ctrl",
												"data-testid": \`group-mode-btn-\${m.id}\`,
												"data-active": isModeActive ? "true" : "false",
												"aria-pressed": isModeActive,
												"data-dsh-tip-title": m.tipTitle,
												"data-dsh-tip": m.tipDesc,
												"data-dsh-tip-tag": "",
												onClick: () => updateMode(m.id),
												children: m.label
											}, m.id);
										})
									}),
									(0, react_jsx_runtime.jsxs)("div", {
										style: { display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" },
										children: [
											(0, react_jsx_runtime.jsx)("button", {
												type: "button",
												className: "dsh-ghub-btn dsh-group-bar-ctrl",
												"data-testid": "toggle-dsh-teaming-btn",
												"data-active": showTeaming ? "true" : "false",
												"aria-pressed": showTeaming,
												"data-dsh-tip-title": \`多 DSH 跨实例组队联机（邀请码：\${activeRoom.inviteCode}）\`,
												"data-dsh-tip": "点击展开或收起跨 DSH 实例联邦组队面板：可将本群邀请码发给队友，或填入队友 DSH 实例地址与邀请码组建多人多 Agent 联机群聊。",
												"data-dsh-tip-tag": "",
												onClick: () => setShowTeaming((v) => !v),
												children: \`多 DSH 组队 (\${activeRoom.inviteCode})\`
											}),
											(0, react_jsx_runtime.jsx)("button", {
												type: "button",
												className: "dsh-ghub-btn dsh-group-bar-ctrl",
												"data-active": showSyncFeed ? "true" : "false",
												"aria-pressed": showSyncFeed,
												"data-dsh-tip-title": \`群组实时同步消息流（共 \${(activeRoom.messages || []).length} 条）\`,
												"data-dsh-tip": "点击展开或收起本群跨账户 Agent 与飞书、钉钉、企业微信、Telegram 等外部群机器人的实时同步消息预览。",
												"data-dsh-tip-tag": "",
												onClick: () => setShowSyncFeed((v) => !v),
												children: showSyncFeed ? "收起同步消息" : \`同步消息 (\${(activeRoom.messages || []).length})\`
											}),
											(0, react_jsx_runtime.jsx)("button", {
												type: "button",
												className: "dsh-ghub-btn dsh-group-bar-ctrl",
												"data-testid": "open-group-settings-btn",
												"data-active": "false",
												"data-dsh-tip-title": \`群设置 (\${(activeRoom.agentIds || []).length}A·\${(activeRoom.connectorIds || []).length}B)\`,
												"data-dsh-tip": \`该群组目前成员有 \${(activeRoom.agentIds || []).length} Agent \${(activeRoom.connectorIds || []).length} Bot。点击进入群组配置中心，管理跨账户 Agent 节点、外部机器人桥接及协同规则。\`,
												"data-dsh-tip-tag": "",
												onClick: () => globalThis.__dshSelectMainPanel?.("dsh-group-hub"),
												children: \`群设置 (\${(activeRoom.agentIds || []).length}A·\${(activeRoom.connectorIds || []).length}B)\`
											})
										]
									})
								]
							})
						]
					}),
					!barCollapsed && showTeaming && (0, react_jsx_runtime.jsxs)("div", {
						className: "dsh-ghub-card",
						"data-testid": "dsh-teaming-panel",
						style: { padding: "10px 12px", marginTop: 2 },
						children: [
							(0, react_jsx_runtime.jsxs)("div", {
								style: { display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, flexWrap: "wrap" },
								children: [
									(0, react_jsx_runtime.jsxs)("span", {
										style: { fontSize: 12, fontWeight: 600 },
										children: [
											"多 DSH 实例组队联机 · 本群邀请码: ",
											(0, react_jsx_runtime.jsx)("code", { children: activeRoom.inviteCode })
										]
									}),
									(0, react_jsx_runtime.jsx)("button", {
										type: "button",
										className: "dsh-ghub-btn dsh-group-bar-ctrl",
										"data-dsh-tip-title": "复制本群组队联机口令",
										"data-dsh-tip": "一键复制当前 DSH 实例访问地址与本群专属邀请码，发送给队友即可在对方 DSH 中填入接入本群。",
										"data-dsh-tip-tag": "一键复制",
										onClick: copyTeamInvite,
										children: "复制本群组队口令（发给队友）"
									})
								]
							}),
							(0, react_jsx_runtime.jsxs)("div", {
								style: { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: 8, alignItems: "center", marginTop: 4 },
								children: [
									(0, react_jsx_runtime.jsx)("input", {
										className: "dsh-ghub-input",
										style: { height: 32 },
										"data-dsh-tip-title": "队友 DSH 实例 HTTP/HTTPS 地址",
										"data-dsh-tip": "填写队友暴露在局域网、Tailscale 或公网隧道的 DSH 实例地址，群消息将通过联邦 Webhook 自动双向同步。",
										placeholder: "队友 DSH 实例地址（如 https://xxx.run.app 或局域网 IP）",
										value: teamJoin.peerUrl,
										onChange: (e) => setTeamJoin({ ...teamJoin, peerUrl: e.target.value })
									}),
									(0, react_jsx_runtime.jsx)("input", {
										className: "dsh-ghub-input",
										style: { height: 32 },
										"data-dsh-tip-title": "联邦群组邀请码",
										"data-dsh-tip": \`填写目标群组的联邦邀请码（留空则默认使用本群邀请码 \${activeRoom.inviteCode}）。\`,
										placeholder: \`邀请码（默认 \${activeRoom.inviteCode}）\`,
										value: teamJoin.inviteCode,
										onChange: (e) => setTeamJoin({ ...teamJoin, inviteCode: e.target.value })
									}),
									(0, react_jsx_runtime.jsx)("input", {
										className: "dsh-ghub-input",
										style: { height: 32 },
										"data-dsh-tip-title": "队友 Agent 席位名称",
										"data-dsh-tip": "为接入本群的队友 DSH 节点设置显示名称，接入后将自动生成对应的 @handle 点名按钮。",
										placeholder: "队友 Agent 名称（如：队友安全 Agent）",
										value: teamJoin.agentName,
										onChange: (e) => setTeamJoin({ ...teamJoin, agentName: e.target.value })
									}),
									(0, react_jsx_runtime.jsx)("button", {
										type: "button",
										className: "dsh-ghub-btn dsh-ghub-btn-primary",
										style: { height: 32, padding: "0 14px" },
										"data-dsh-tip-title": "立即组队接入本群",
										"data-dsh-tip": "验证邀请码并将队友 DSH 实例注册为本群协同 Agent 席位，立即开启跨实例多人联机协同。",
										"data-dsh-tip-tag": "建立联机",
										onClick: handleJoinPeerDsh,
										children: "立即组队接入"
									})
								]
							}),
							teamNotice && (0, react_jsx_runtime.jsx)("div", {
								style: { fontSize: 11.5, color: "var(--dsw-alias-brand-primary, #4d6bfe)" },
								children: teamNotice
							})
						]
					}),
					!barCollapsed && showSyncFeed && (0, react_jsx_runtime.jsx)("div", {
						style: {
							display: "flex",
							flexDirection: "column",
							gap: 6,
							maxHeight: 180,
							overflowY: "auto",
							paddingTop: 4
						},
						children: (activeRoom.messages || []).slice(-6).map((msg) => (0, react_jsx_runtime.jsxs)("div", {
							style: {
								fontSize: 12,
								padding: "5px 10px",
								borderRadius: 8,
								background: "var(--dsw-alias-bg-layer-2, rgba(128,128,128,0.06))"
							},
							children: [
								(0, react_jsx_runtime.jsxs)("div", {
									style: { display: "flex", justifyContent: "space-between", gap: 8 },
									children: [
										(0, react_jsx_runtime.jsxs)("strong", {
											children: [msg.senderName, " · ", msg.senderBadge]
										}),
										(0, react_jsx_runtime.jsx)("span", {
											style: { fontSize: 11, color: "var(--dsw-alias-label-tertiary)" },
											children: new Date(msg.createdAt).toLocaleTimeString()
										})
									]
								}),
								(0, react_jsx_runtime.jsx)("div", {
									style: { whiteSpace: "pre-wrap", color: "var(--dsw-alias-label-primary)" },
									children: msg.text
								})
							]
						}, msg.id))
					})
				]
			});
		}`;

  if (content.includes('function DshGroupRoomNativeBar(')) {
    content = rep(content,
      /\t*function DshGroupRoomNativeBar\(\{ sessionId \}\) \{[\s\S]*?\n\t*\}\n\t*function HeroShell\(/,
      `${groupRoomNativeBarCode}\nfunction HeroShell(`,
    );
  } else {
    content = rep(content,
      'function HeroShell(',
      `${groupRoomNativeBarCode}\nfunction HeroShell(`,
    );
  }

  content = rep(content,
    /children:\[renderSlot\(`conversation\.hero\.frame`,\{hero:hero&&props\.variant!==`embedded`\},\{children:\(0,react_jsx_runtime\.jsxs\)\(`div`,\{className:ConversationRoot_module_css_default\.scrollBody,"data-conversation-scroll":``,children:\[sessionId===void 0\?null:\(0,react_jsx_runtime\.jsx\)\(Views,\{\}\),composerSeat\]\}\)\}\),\(0,react_jsx_runtime\.jsx\)\(WidthControls,\{/,
    // Group room bar is mounted once by the harness plugin overlay portal
    // (mountConversationInsets -> GroupRoomBarHost, pinned to the scroll body).
    // An inline copy here used to render a second, offset bar on top of it.
    `children: [renderSlot("conversation.hero.frame", { hero: hero && props.variant !== "embedded" }, { children: (0, react_jsx_runtime.jsxs)("div", { className: ConversationRoot_module_css_default.scrollBody, "data-conversation-scroll": "", children: [sessionId === void 0 ? null : (0, react_jsx_runtime.jsx)(Views, {}), composerSeat] }) }), (0, react_jsx_runtime.jsx)(SshServerTelemetryDrawer, { sessionId }), (0, react_jsx_runtime.jsx)(WidthControls, {`,
  );

  // 9. Inject SshComposerControl right after permission & plan in InputBar modes
  content = rep(content,
    /className:InputBar_module_css_default\.modes,children:\[sessionId===void 0\?null:renderSlot\(`conversation\.input\.permission`,\{locked\}\),sessionId===void 0\?null:renderSlot\(`conversation\.input\.plan`,\{locked\}\)\]/,
    `className: InputBar_module_css_default.modes,\n\t\t\t\t\t\t\t\t\t\t\tchildren: [sessionId === void 0 ? null : renderSlot("conversation.input.permission", { locked }), sessionId === void 0 ? null : renderSlot("conversation.input.plan", { locked }), sessionId === void 0 ? null : (0, react_jsx_runtime.jsx)(SshComposerControlSafe, { sessionId, locked })]`,
  );

  // 10. Guard InputHub passive queries against transient sessions service unavailability
  content = rep(content,
    /canPickFiles\(id\)\{const binding=this\.sessions\(\)\.binding\(id\);return binding!==void 0&&this\.shells\.get\(binding\)\?\.canPickFiles\(\)===true\}/,
    `canPickFiles(id) {\n\t\t\t\tconst binding = this.rootCtx.get("sessions")?.binding(id);\n\t\t\t\treturn binding !== void 0 && this.shells.get(binding)?.canPickFiles() === true;\n\t\t\t}`,
  );
  content = rep(content,
    /pickFiles\(id\)\{const binding=this\.sessions\(\)\.binding\(id\);if\(binding!==void 0\)this\.shells\.get\(binding\)\?\.pickFiles\(\)\}/,
    `pickFiles(id) {\n\t\t\t\tconst binding = this.rootCtx.get("sessions")?.binding(id);\n\t\t\t\tif (binding !== void 0) this.shells.get(binding)?.pickFiles();\n\t\t\t}`,
  );
  content = rep(content,
    /inputTriggers\(id\)\{const binding=this\.sessions\(\)\.binding\(id\);return binding===void 0\?void 0:this\.controller\(binding\.ctx\)\}/,
    `inputTriggers(id) {\n\t\t\t\tconst binding = this.rootCtx.get("sessions")?.binding(id);\n\t\t\t\treturn binding === void 0 ? void 0 : this.controller(binding.ctx);\n\t\t\t}`,
  );
  content = rep(content,
    /controller\(actx\)\{if\(this\.sessions\(\)\.sessionOf\(actx\)===void 0\)return void 0;return this\.rootCtx\.get\(`inputTriggers`\)\?\.sessionOf\(actx\)\}popup\(actx\)\{if\(this\.sessions\(\)\.sessionOf\(actx\)===void 0\)return void 0;return this\.rootCtx\.get\(`commandUi`\)\?\.popupFor\(actx\)\}/,
    `controller(actx) {\n\t\t\t\tif (this.rootCtx.get("sessions")?.sessionOf(actx) === void 0) return void 0;\n\t\t\t\treturn this.rootCtx.get("inputTriggers")?.sessionOf(actx);\n\t\t\t}\n\t\t\tpopup(actx) {\n\t\t\t\tif (this.rootCtx.get("sessions")?.sessionOf(actx) === void 0) return void 0;\n\t\t\t\treturn this.rootCtx.get("commandUi")?.popupFor(actx);\n\t\t\t}`,
  );

  writePatchFile(PATCH_NAME, filePath, content, [
    'function DshGroupRoomNativeBar(',
    'data-window-drag',
    'globalThis.__dshCreateNewTab = createNewTab;',
    'const binding = this.rootCtx.get("sessions")?.binding(id);',
  ], tracker);
}

function patchWorkspaceClient(rootDir: string): void {
  const filePath = path.join(
    rootDir,
    'node_modules',
    '@deepseek-ai',
    'dsh-client-ui-workspace',
    'lib',
    'client.js',
  );
  if (!fs.existsSync(filePath)) {
    markMissing('client-ui-workspace', filePath);
    return;
  }
  let content = fs.readFileSync(filePath, 'utf8');
  // 性能版（2026-12-17）：水合期每次列表变更都会全量扫描会话表找 mainView 保留
  // 会话（实测启动期该函数累计自耗时 ~1.1s）。加惰性校验缓存：列表引用变化时先
  // O(1) 验证上次结果仍被保留才沿用，只有保留会话真正变更才重扫。
  const dshMainSessionIdV2 =
    'function __dshMainSessionId(list){const retained=globalThis.__dshMainRetainedSessionId??globalThis.__dshBrowserTabsStore?.activeSessionId;const byId=list?.byId;if(retained&&byId?.[retained])return retained;const c=__dshMainSessionId.cache;if(c&&c.byId===byId)return c.id;if(c&&c.id!==void 0&&byId?.[c.id]&&(byId[c.id].retainedBy.mainView??0)>0){c.byId=byId;return c.id}const id=Object.values(byId??{}).find(session=>(session.retainedBy.mainView??0)>0)?.id;__dshMainSessionId.cache={byId:byId,id:id};return id}';
  if (content.includes('function __dshMainSessionId(')) {
    let upgraded = false;
    if (!content.includes('__dshMainSessionId.cache')) {
      const oldMainRe = /function __dshMainSessionId\(list\)\{[^{}]*\}/;
      if (oldMainRe.test(content)) {
        content = content.replace(oldMainRe, dshMainSessionIdV2);
        upgraded = true;
      }
    }
    if (content.includes('if(tabStore.closedIds.has(session.id) && session.blank) return archivedFilter === "show" || archivedFilter === "only";')) {
      // Upgrade 2026-12-17（严格 1:1）：被关闭的会话标签在侧栏也必须一起隐藏，
      // 否则关闭非空白会话标签后侧栏行还在、顶部却没有对应选项卡（左侧多于顶部）。
      content = content.replace(
        'if(tabStore.closedIds.has(session.id) && session.blank) return archivedFilter === "show" || archivedFilter === "only";',
        'if(tabStore.closedIds.has(session.id)) return archivedFilter === "show" || archivedFilter === "only";',
      );
      upgraded = true;
    }
    if (!content.includes('awaitedByOpt') && content.includes('if(tabStore.closedIds.has(session.id)) return archivedFilter === "show" || archivedFilter === "only";')) {
      // Upgrade 2026-12-17（顶部栏新建对话抖动）：占位标签在途时侧栏同步隐藏它即将
      // 认领的新真实会话行，避免「侧栏多一行 + 顶部两个同名标签」的闪跳。
      content = content.replace(
        'if(tabStore.closedIds.has(session.id)) return archivedFilter === "show" || archivedFilter === "only";',
        'if(tabStore.closedIds.has(session.id)) return archivedFilter === "show" || archivedFilter === "only";\n' +
        '\t\t\t\t\tif (tabStore.optimisticTabs && tabStore.optimisticTabs.size > 0 && !tabStore.stableKeys.has(session.id) && !(tabStore.claimedOptSessions && tabStore.claimedOptSessions.has(session.id))) {\n' +
        '\t\t\t\t\t\tlet awaitedByOpt = false;\n' +
        '\t\t\t\t\t\tfor (const optMeta of tabStore.optimisticTabs.values()) {\n' +
        '\t\t\t\t\t\t\tif (optMeta && optMeta.knownIds && optMeta.knownIds.size > 0 && !optMeta.knownIds.has(session.id)) { awaitedByOpt = true; break; }\n' +
        '\t\t\t\t\t\t}\n' +
        '\t\t\t\t\t\tif (awaitedByOpt) return false;\n' +
        '\t\t\t\t\t}',
      );
      upgraded = true;
    }
    // 加固：knownIds 为空（会话列表尚未水合时点新建）不做抑制，避免误隐藏已有会话。
    const awaitedLoopOldW = 'if (optMeta && optMeta.knownIds && !optMeta.knownIds.has(session.id)) { awaitedByOpt = true; break; }';
    const awaitedLoopNewW = 'if (optMeta && optMeta.knownIds && optMeta.knownIds.size > 0 && !optMeta.knownIds.has(session.id)) { awaitedByOpt = true; break; }';
    if (content.includes(awaitedLoopOldW)) {
      content = content.split(awaitedLoopOldW).join(awaitedLoopNewW);
      upgraded = true;
    }
    if (content.includes('if (session.origin === "subagent" || session.origin === "side") return false;')) {
      // Upgrade: bundles patched before the fix hid side-panel-origin sessions
      // from the workspace sidebar unconditionally. When the pinned session
      // panel is collapsed or fails to restore, such sessions become
      // unreachable from every visible surface (sidebar, tabs, search) while
      // still holding the window title. The sidebar is the session inventory:
      // keep side-origin sessions listed so they can be re-opened.
      content = content.replace(
        'if (session.origin === "subagent" || session.origin === "side") return false;',
        'if (session.origin === "subagent") return false;',
      );
      upgraded = true;
    }
    const roomBoundWithBlank = 'if (globalThis.__dshGroupHubStore?.getRoomForSession?.(session.id) && !(typeof globalThis.__dshIsBlankGroupRoom === "function" && globalThis.__dshIsBlankGroupRoom(session.id))) return false;';
    const roomBoundPlain = 'if (globalThis.__dshGroupHubStore?.getRoomForSession?.(session.id)) return false;';
    if (content.includes(roomBoundWithBlank)) {
      // Upgrade: a blank group room used to release its carrier session back to
      // the sidebar while the tab strip kept suppressing it — the sidebar then
      // listed one row more than there were tabs (the "新会话" row duplicated
      // the room row). The room row already represents that session.
      content = content.replace(roomBoundWithBlank, roomBoundPlain);
      upgraded = true;
    }
    if (/if \(session\.blank && session\.id !== _current\) return false;\s*\n\t*/.test(content)) {
      // Upgrade: stop hiding non-current blank sessions. That rule made the row
      // the user just left disappear on every session / group-room switch; blank
      // placeholders are now closed through closedIds when their tab closes.
      content = content.replace(/if \(session\.blank && session\.id !== _current\) return false;\s*\n\t*/, '');
      upgraded = true;
    }
    if (content.includes('const selected=node.id===currentId;')) {
      // Upgrade: sidebar selection exclusivity. While a group room is active the
      // session row acting as the room carrier must not render selected — the
      // room row owns the highlight; without this both rows light up at once.
      content = content.replace(
        'const selected=node.id===currentId;',
        'const selected=node.id===currentId&&!(typeof globalThis.__dshGroupHubStore==="object"&&globalThis.__dshGroupHubStore?.activeRoomMode);',
      );
      upgraded = true;
    }
    if (/typeof react_dom\?\.flushSync/.test(content)) {
      // Upgrade: same undeclared react_dom guard as the conversation bundle —
      // this injected store must use the helper published on globalThis.
      content = content.replace(FLUSH_SYNC_OLD_RE, FLUSH_SYNC_NEW);
      upgraded = true;
    }
    if (upgraded) fs.writeFileSync(filePath, content);
    markApplied('client-ui-workspace', filePath);
    return;
  }
  const { rep, tracker } = makeDshRep();

  // 1. Update sessionVisible and groupByWorkspace (fork build natively provides
  //    owningGroupKey/orderByRecency/pinCurrentBlank/sectionMembers/sessionTitle)
  content = rep(content,
    'function currentRowSessionId(list){let session=Object.values(list.byId).find(row=>(row.retainedBy.mainView??0)>0);',
    dshMainSessionIdV2 + 'function currentRowSessionId(list){const preferred=__dshMainSessionId(list);if(preferred!==void 0)return preferred;let session=Object.values(list.byId).find(row=>(row.retainedBy.mainView??0)>0);',
  );
  content = rep(content,
    /function sessionVisible\(session,current,archived,archivedFilter\)\{[\s\S]*?\}(?=function sectionMembers\()/,
    `function sessionVisible(session, _current, archived, archivedFilter) {
				if (session.origin === "subagent") return false;
				if (globalThis.__dshGroupHubStore?.getRoomForSession?.(session.id)) return false;
				// 侧栏与顶部标签共用同一 closedIds 过滤（2026-12-17 严格 1:1）：
				// 标签被关闭/归档的会话，侧栏行同步隐藏；空白占位与真实会话规则一致，
				// 避免「左侧对话比顶部选项卡多」。
				const tabStore = globalThis.__dshBrowserTabsStore;
				if (tabStore) {
					if(tabStore.closedIds.has(session.id)) return archivedFilter === "show" || archivedFilter === "only";
					// 新建对话占位标签在途时，侧栏同步隐藏它即将认领的新真实会话行，
					// 避免创建瞬间「侧栏多一行 + 顶部两个同名标签」的抖动。
					if (tabStore.optimisticTabs && tabStore.optimisticTabs.size > 0 && !tabStore.stableKeys.has(session.id) && !(tabStore.claimedOptSessions && tabStore.claimedOptSessions.has(session.id))) {
						let awaitedByOpt = false;
						for (const optMeta of tabStore.optimisticTabs.values()) {
							if (optMeta && optMeta.knownIds && optMeta.knownIds.size > 0 && !optMeta.knownIds.has(session.id)) { awaitedByOpt = true; break; }
						}
						if (awaitedByOpt) return false;
					}
					if (tabStore.noTabsHomeMode && (session.id === tabStore.homeStandbySessionId || session.blank)) {
						return false;
					}
				}
				switch (archivedFilter) {
					case "default": return !archived.has(session.id);
					case "show": return true;
					case "only": return archived.has(session.id);
					default: return assertNever$1(archivedFilter);
				}
			}`,
  );

  content = rep(content,
    /function groupByWorkspace\(list,workspaces,archived,archivedFilter,ungroupedOrder\)\{[\s\S]*?\}(?=function visiblePendingKind\()/,
    `function groupByWorkspace(list, workspaces, archived, archivedFilter, ungroupedOrder) {
				const current = currentRowSessionId(list);
				const groups = [];
				const accounted = /* @__PURE__ */ new Set();
				const explicitIds = new Set(workspaces.flatMap((w) => w.sessionIds));
				for (const workspace of workspaces) {
					const members = [];
					const extraIds = list.ids.filter((id) => !explicitIds.has(id) && list.byId[id]?.cwd === workspace.path);
					const candidateIds = [...workspace.sessionIds, ...extraIds];
					for (const id of candidateIds) {
						const summary = list.byId[id];
						if (summary === void 0 || accounted.has(id)) continue;
						accounted.add(id);
						if (!sessionVisible(summary, current, archived, archivedFilter)) continue;
						members.push(summary);
					}
					if (archivedFilter === "only" && members.length === 0) continue;
					groups.push(buildGroup(workspace.workspaceId, workspace.workspaceId, workspace.path, Date.parse(workspace.createdAt), workspace.title, members));
				}
				const wsPaths = new Set(workspaces.map((w) => w.path));
				const stray = list.ids.map((id) => list.byId[id]).filter((s) => s !== void 0 && !s.blank && !accounted.has(s.id) && !wsPaths.has(s.cwd) && sessionVisible(s, current, archived, archivedFilter));
				if (stray.length > 0) groups.push(buildGroup("", void 0, void 0, void 0, "", orderedUngrouped(stray, ungroupedOrder, list.byId)));
				return groups;
			}`,
  );

  // 2. Disable AnimatedRows flash in SessionTree and FlatList
  content = rep(content,
    'ready:list.phase===`ready`&&workspaceReady&&!nativeDragActive,',
    'ready: false,',
  );
  content = rep(content,
    'ready:list.phase===`ready`&&workspaceReady&&drag===null,',
    'ready: false,',
  );

  // 2b. Sidebar selection exclusivity: while a group room is active, the session
  //     row acting as the room carrier must NOT render selected — the room row
  //     owns the highlight. syncActiveTabSession keeps activeRoomMode in sync.
  content = rep(content,
    'const selected=node.id===currentId;',
    `const selected=node.id===currentId&&!(typeof globalThis.__dshGroupHubStore==="object"&&globalThis.__dshGroupHubStore?.activeRoomMode);`,
  );

  // 3. Update connectBlank, createInWorkspace, startSession, archiveSession, clearArchivedCurrent,
  //    clearMain, replaceMain, renameSession (fork build natively absorbed most of these;
  //    only the __dsh* harness hooks still need injecting)
  content = rep(content,
    /clearMain\(\)\{const previous=this\.mainReference;this\.mainReference=void 0;this\.selection\.set\(\{\}\);this\.recentViews\.show\(void 0\);previous\?\.release\(\);this\.ctx\.layout\.selectPanel\(null\)\}/,
    `clearMain() {
				const previous = this.mainReference;
				this.mainReference = void 0;
				globalThis.__dshMainRetainedSessionId = void 0;
				this.selection.set({});
				this.recentViews.show(void 0);
				previous?.release();
				globalThis.__dshPublishMain?.();
				this.ctx.layout.selectPanel(null);
			}`,
  );

  content = rep(content,
    /replaceMain\(target,signal,panel,beforeOpen\)\{signal\.throwIfAborted\(\);const reference=this\.sessions\.retain\(target,\{source:`mainView`,facets:\{conversation:true\}\}\);try\{signal\.throwIfAborted\(\);beforeOpen\?\.\(reference\.sessionId\);if\(signal\.aborted\)\{reference\.release\(\);return\}const subagentAddress=typeof target===`string`\?this\.sessions\.subagentAddress\(reference\.sessionId\):target;this\.selection\.set\(\{sessionId:reference\.sessionId,\.\.\.subagentAddress===void 0\?\{\}:\{subagentAddress\}\}\)\}catch\(error\)\{reference\.release\(\);throw error\}const previous=this\.mainReference;this\.mainReference=reference;this\.recentViews\.show\(reference\.sessionId\);previous\?\.release\(\);if\(panel===`reveal`\)this\.ctx\.layout\.selectPanel\(null\)\}/,
    `replaceMain(target, signal, panel, beforeOpen) {
				signal.throwIfAborted();
				const reference = this.sessions.retain(target, { source: "mainView", facets: { conversation: true } });
				try {
					signal.throwIfAborted();
					globalThis.__dshBrowserTabsStore?.resolveOptimisticTab?.(reference.sessionId);
					globalThis.__dshGroupHubStore?.syncActiveTabSession?.(reference.sessionId);
					beforeOpen?.(reference.sessionId);
					if (signal.aborted) {
						reference.release();
						return;
					}
					const subagentAddress = typeof target === "string" ? this.sessions.subagentAddress(reference.sessionId) : target;
					this.selection.set({
						sessionId: reference.sessionId,
						...subagentAddress === void 0 ? {} : { subagentAddress }
					});
				} catch (error) {
					reference.release();
					throw error;
				}
				const prevSessionId = this.mainReference?.sessionId;
				const previous = this.mainReference;
				this.mainReference = reference;
				this.recentViews.show(reference.sessionId);
				globalThis.__dshMainRetainedSessionId=reference.sessionId;
				globalThis.__dshActiveSessionId = reference.sessionId;
				if(prevSessionId&&prevSessionId!==reference.sessionId){globalThis.__dshTriggerSessionTransition?.(prevSessionId,reference.sessionId,\`sidebar\`)}
				const tabStore = globalThis.__dshBrowserTabsStore;
				if (tabStore) {
					const boundRoom = globalThis.__dshGroupHubStore?.getRoomForSession?.(reference.sessionId);
					const orderKey = boundRoom ? \`__room__:\` + boundRoom : reference.sessionId;
					tabStore.closedIds.delete(orderKey);
					if (!boundRoom) tabStore.closedIds.delete(reference.sessionId);
					if (!tabStore.order.includes(orderKey)) tabStore.order.push(orderKey);
					tabStore.activeSessionId = reference.sessionId;
					tabStore.optimisticActiveId = void 0;
					tabStore.emit(true);
				}
				previous?.release();
				globalThis.__dshPublishMain?.();
				if (panel === "reveal") this.ctx.layout.selectPanel(null);
			}`,
  );

  // 3b. Guard openSession against empty targets and drive it through the layout
  //     navigation signal so switches stay smooth (no-flash transition hook).
  //     createNewTab redirect must not re-enter itself: honour __fromCreateNewTab.
  // 2026-12-16（0.3.0 升级）：dsh-upstream-sync section 8 对同一 openSession 做
  // 完全相同的改写且 sync 先于补丁器运行——新形态已就位时跳过本步，否则非可选
  // miss 会冻结 tracker 并级联拒写整个 workspace 补丁。
  const OPEN_SESSION_V2 = 'openSession(target){if(!target)return;const nav=AbortSignal.any([this.ctx.layout.beginNavigation(),this.lifetime.signal]);this.replaceMain(target,nav,`reveal`)}';
  if (!content.includes(OPEN_SESSION_V2)) {
    content = rep(content,
      'openSession(target){this.replaceMain(target,this.lifetime.signal,`reveal`)}',
      OPEN_SESSION_V2,
    );
  }

  content = rep(content,
    /startSession:\(workspaceId,options\)=>\{uiWorkspace\.startSession\(workspaceId,options\)\}/,
    `startSession: (workspaceId, options) => {
					globalThis.__dshGroupHubStore?.leaveGroupRoom?.();
					const fromCreateTab = !!(options && options.__fromCreateNewTab);
					if (!fromCreateTab && !globalThis.__dshCreatingNewTab && globalThis.__dshCreateNewTab && (!options || (!options.draft && !options.agentPreset))) {
						globalThis.__dshCreateNewTab(void 0, { workspaceId });
						return;
					}
					if (globalThis.__dshBrowserTabsStore) {
						globalThis.__dshBrowserTabsStore.noTabsHomeMode = false;
						globalThis.__dshBrowserTabsStore.awaitingStandbySession = false;
						globalThis.__dshBrowserTabsStore.emit?.();
					}
					uiWorkspace.startSession(workspaceId, options);
				}`,
  );

  // 4. Expose globalThis.__dshSelectMainPanel and inject 自动化任务 + 群组 (Groups) with all rooms directly below 默认工作区
  if (!content.includes('globalThis.__dshSelectMainPanel =')) {
    content = rep(content,
      'ctx.slots.inject(`sidebar.workspaces`,()=>ctx.slots.register({',
      `globalThis.__dshSelectMainPanel = (panelId) => {
				try {
					ctx.layout.selectPanel(panelId);
				} catch (_e) {}
			};
			ctx.slots.inject("sidebar.workspaces", () => ctx.slots.register({`,
    );
  }

  const workspaceGroupsSectionCode = `		function getDshGroupHubStore() {
			if (!globalThis.__dshGroupHubStore) {
				const st = {
					rev: 0,
					rooms: [],
					agents: [],
					connectors: [],
					busyAgentIds: new Set(),
					busyConnectorIds: new Set(),
					activeRoomId: "room-core-collab",
					activeRoomMode: false,
					roomSessionMap: (() => {
						const initial = {};
						try {
							const raw = window.localStorage.getItem("dsh_group_room_session_map_v1");
							if (raw) {
								const parsed = JSON.parse(raw);
								if (parsed && typeof parsed === "object") {
									for (const [rid, sid] of Object.entries(parsed)) {
										if (typeof rid === "string" && typeof sid === "string" && rid && sid && !sid.startsWith("__opt_tab_")) {
											initial[rid] = sid;
										}
									}
								}
							}
						} catch (_e) {}
						return initial;
					})(),
					sessionRoomMap: (() => {
						const initial = {};
						try {
							const raw = window.localStorage.getItem("dsh_group_room_session_map_v1");
							if (raw) {
								const parsed = JSON.parse(raw);
								if (parsed && typeof parsed === "object") {
									for (const [rid, sid] of Object.entries(parsed)) {
										if (typeof rid === "string" && typeof sid === "string" && rid && sid && !sid.startsWith("__opt_tab_")) {
											initial[sid] = rid;
										}
									}
								}
							}
						} catch (_e) {}
						return initial;
					})(),
					groupExpanded: true,
					showAddRoom: false,
					loaded: false,
					loading: false,
					listeners: new Set(),
					_roomPatchSeq: {},
					_roomPendingPatch: {},
					_roomSyncInFlight: {},
					_serverActiveRoomId: void 0,
					syncServerActiveRoom(roomId) {
						const normalized = roomId || null;
						if (st._serverActiveRoomId === normalized) return;
						st._serverActiveRoomId = normalized;
						fetch("/api/superagent-groups/active-room", {
							method: "POST",
							headers: { "content-type": "application/json" },
							body: JSON.stringify({ roomId: normalized })
						}).catch(() => {
							if (st._serverActiveRoomId === normalized) st._serverActiveRoomId = void 0;
						});
					},
					patchRoomOptimistic(roomId, patch) {
						if (!roomId || !patch || typeof patch !== "object") return;
						const nextSeq = (st._roomPatchSeq[roomId] || 0) + 1;
						st._roomPatchSeq[roomId] = nextSeq;
						st._roomPendingPatch[roomId] = Object.assign({}, st._roomPendingPatch[roomId] || {}, patch);
						let found = false;
						st.rooms = (st.rooms || []).map((r) => {
							if (r.id !== roomId) return r;
							found = true;
							return Object.assign({}, r, patch, { updatedAt: new Date().toISOString() });
						});
						if (found) st.emit(true);
						if (st._roomSyncInFlight[roomId]) return;
						st._roomSyncInFlight[roomId] = true;
						const drain = async () => {
							try {
								while (st._roomPendingPatch[roomId]) {
									const payload = st._roomPendingPatch[roomId];
									delete st._roomPendingPatch[roomId];
									const sentSeq = st._roomPatchSeq[roomId];
									const resp = await fetch(\`/api/superagent-groups/rooms/\${encodeURIComponent(roomId)}\`, {
										method: "PUT",
										headers: { "content-type": "application/json" },
										body: JSON.stringify(payload)
									});
									if (!resp.ok) throw new Error("HTTP " + resp.status);
									const data = await resp.json();
									if (!data || !data.ok) throw new Error(data?.error || "Room update failed");
									if (sentSeq === st._roomPatchSeq[roomId] && !st._roomPendingPatch[roomId] && Array.isArray(data.rooms)) {
										st.updateFromApi({ ok: true, rooms: data.rooms });
									}
								}
							} catch (_e) {
								st.load().catch(() => {});
							} finally {
								st._roomSyncInFlight[roomId] = false;
								if (st._roomPendingPatch[roomId]) {
									st._roomSyncInFlight[roomId] = true;
									drain();
								}
							}
						};
						drain();
					},
					removeRoomOptimistic(roomId) {
						if (!roomId) return;
						const roomTabId = "__room__:" + roomId;
						const tabStore = globalThis.__dshBrowserTabsStore;
						const boundSid = st.roomSessionMap[roomId];
						if (boundSid) {
							delete st.sessionRoomMap[boundSid];
							delete st.roomSessionMap[roomId];
							st.persistRoomSessionMap();
						}
						st.rooms = (st.rooms || []).filter((r) => r.id !== roomId);
						if (st.activeRoomId === roomId) {
							st.activeRoomMode = false;
							st.activeRoomId = st.rooms[0]?.id || "";
							st.syncServerActiveRoom(null);
						}
						if (tabStore) {
							tabStore.closedIds.add(roomTabId);
							if (boundSid) tabStore.closedIds.add(boundSid);
							const oi = tabStore.order.indexOf(roomTabId);
							if (oi !== -1) tabStore.order.splice(oi, 1);
							tabStore.emit(true);
						}
						st.emit(true);
						fetch(\`/api/superagent-groups/rooms/\${encodeURIComponent(roomId)}\`, {
							method: "DELETE"
						}).then((resp) => resp.ok ? resp.json() : null).then((data) => {
							if (data && data.ok && Array.isArray(data.rooms)) {
								st.updateFromApi({ ok: true, rooms: data.rooms });
							}
						}).catch(() => {});
					},
					reorderRoomsOptimistic(roomIds) {
						if (!Array.isArray(roomIds) || roomIds.length === 0) return;
						const byId = new Map((st.rooms || []).map((r) => [r.id, r]));
						const next = [];
						const seen = new Set();
						for (const id of roomIds) {
							const rm = byId.get(id);
							if (rm && !seen.has(id)) {
								next.push(rm);
								seen.add(id);
							}
						}
						for (const rm of (st.rooms || [])) {
							if (!seen.has(rm.id)) next.push(rm);
						}
						st.rooms = next;
						st.emit(true);
						fetch("/api/superagent-groups/rooms/reorder", {
							method: "PUT",
							headers: { "content-type": "application/json" },
							body: JSON.stringify({ roomIds: next.map((r) => r.id) })
						}).catch(() => {});
					},
					persistRoomSessionMap() {
						try {
							const clean = {};
							for (const [rid, sid] of Object.entries(st.roomSessionMap || {})) {
								if (rid && sid && !String(sid).startsWith("__opt_tab_")) {
									clean[rid] = sid;
								}
							}
							window.localStorage.setItem("dsh_group_room_session_map_v1", JSON.stringify(clean));
						} catch (_e) {}
					},
					bindSessionToRoom(sessionId, roomId) {
						if (!sessionId || !roomId) return;
						const prevSid = st.roomSessionMap[roomId];
						if (prevSid && prevSid !== sessionId) {
							delete st.sessionRoomMap[prevSid];
						}
						const prevRoom = st.sessionRoomMap[sessionId];
						if (prevRoom && prevRoom !== roomId && st.roomSessionMap[prevRoom] === sessionId) {
							delete st.roomSessionMap[prevRoom];
						}
						const changed = st.roomSessionMap[roomId] !== sessionId || st.sessionRoomMap[sessionId] !== roomId;
						st.roomSessionMap[roomId] = sessionId;
						st.sessionRoomMap[sessionId] = roomId;
						if (changed) {
							st.persistRoomSessionMap();
							st.emit();
							globalThis.__dshBrowserTabsStore?.emit?.();
						}
					},
					unbindSession(sessionId) {
						if (!sessionId) return;
						const roomId = st.sessionRoomMap[sessionId];
						if (roomId) {
							delete st.sessionRoomMap[sessionId];
							if (st.roomSessionMap[roomId] === sessionId) {
								delete st.roomSessionMap[roomId];
							}
							st.persistRoomSessionMap();
							st.emit();
							globalThis.__dshBrowserTabsStore?.emit?.();
						}
					},
					getRoomForSession(sessionId) {
						if (!sessionId) return null;
						return st.sessionRoomMap[sessionId] || null;
					},
					syncActiveTabSession(sessionId) {
						const roomId = sessionId ? st.getRoomForSession(sessionId) : null;
						if (roomId) {
							const changed = !st.activeRoomMode || st.activeRoomId !== roomId;
							st.activeRoomId = roomId;
							st.activeRoomMode = true;
							if (changed) {
								st.emit();
							}
							st.syncServerActiveRoom(roomId);
						} else {
							if (st.activeRoomMode) {
								st.activeRoomMode = false;
								st.emit();
							}
							st.syncServerActiveRoom(null);
						}
					},
					resolveRoomMemberStatus(kind, member, rm) {
						if (!member) return "失去联系";
						if (
							member.enabled === false ||
							member.status === "offline" ||
							member.connectionStatus === "disconnected" ||
							member.stats?.lastStatus === "error" ||
							member.stats?.lastStatus === "paused"
						) {
							return "失去联系";
						}
						if (
							(kind === "agent" && st.busyAgentIds.has(member.id)) ||
							(kind === "bot" && st.busyConnectorIds.has(member.id)) ||
							member.status === "busy" ||
							member.runtimeState === "working"
						) {
							return "爆发小宇宙";
						}
						const msgs = Array.isArray(rm?.messages) ? rm.messages : [];
						const rounds = [];
						let curRound = [];
						for (const m of msgs) {
							const isPrompt = m.relayHop === 0 || m.senderType === "human" || m.senderType === "external_bot" || m.senderType === "schedule";
							if (isPrompt && curRound.length > 0) {
								rounds.push(curRound);
								curRound = [m];
							} else {
								curRound.push(m);
							}
						}
						if (curRound.length > 0) rounds.push(curRound);
						const effectiveRounds = rounds.length >= 3 ? rounds.slice(-3) : (msgs.length >= 3 ? msgs.slice(-3).map((m) => [m]) : []);
						if (effectiveRounds.length >= 3) {
							if (kind === "agent") {
								const replied = effectiveRounds.some((r) => r.some((m) => m.senderId === member.id));
								if (!replied) return "休眠";
							} else {
								const active = effectiveRounds.some((r) =>
									r.some(
										(m) =>
											m.senderId === member.id ||
											(Array.isArray(m.broadcastReceipts) &&
												m.broadcastReceipts.some((rc) => rc.connectorId === member.id && rc.status !== "failed"))
									)
								);
								if (!active) return "休眠";
							}
						}
						return "活跃";
					},
					buildRoomMemberColumns(rm) {
						if (!rm) return { leftText: "", rightText: "", agentCount: 0, botCount: 0 };
						const roomAgents = (st.agents || []).filter((a) => (rm.agentIds || []).includes(a.id));
						const roomBots = (st.connectors || []).filter((c) => (rm.connectorIds || []).includes(c.id));
						const leftLines = roomAgents.map((a) => {
							const status = st.resolveRoomMemberStatus("agent", a, rm);
							return \`@\${a.handle} \${a.name}（\${status}）\`;
						});
						const rightLines = roomBots.map((c) => {
							const status = st.resolveRoomMemberStatus("bot", c, rm);
							const cleanName = String(c.name || "Bot").replace(/\\s*\\([^)]*\\)\\s*$/g, "").trim();
							return \`\${cleanName}（\${status}）\`;
						});
						return {
							leftText: leftLines.join("\\n"),
							rightText: rightLines.join("\\n"),
							agentCount: (rm.agentIds || []).length,
							botCount: (rm.connectorIds || []).length
						};
					},
					emit(sync = false) {
						st.rev++;
						const notifyAll = () => {
							st.listeners.forEach((fn) => {
								try {
									fn();
								} catch (_e) {}
							});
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
					subscribe(fn) {
						st.listeners.add(fn);
						return () => st.listeners.delete(fn);
					},
					getSnapshot() {
						return st.rev;
					},
					setActiveRoom(roomId) {
						st.activeRoomId = roomId;
						st.emit();
					},
					async renameRoom(roomId, newName, currentSessionId) {
						const trimmed = (newName ?? "").trim();
						if (!trimmed) return;
						const resp = await fetch(\`/api/superagent-groups/rooms/\${encodeURIComponent(roomId)}\`, {
							method: "PUT",
							headers: { "content-type": "application/json" },
							body: JSON.stringify({ name: trimmed })
						});
						const data = await resp.json();
						if (data.ok) {
							st.updateFromApi({ ok: true, rooms: data.rooms || [] });
							const sid = st.roomSessionMap[roomId] || currentSessionId;
							if (sid) {
								globalThis.__dshBrowserTabsStore?.setCustomTitle?.(sid, trimmed);
							}
						}
					},
					async uploadRoomAvatarFile(roomId, file) {
						if (!file) return;
						const dataUrl = await new Promise((resolve) => {
							const reader = new FileReader();
							reader.onload = () => {
								const img = new Image();
								img.onload = () => {
									const maxDim = 96;
									const scale = Math.min(1, maxDim / Math.max(1, img.naturalWidth), maxDim / Math.max(1, img.naturalHeight));
									const w = Math.max(1, Math.round(img.naturalWidth * scale));
									const h = Math.max(1, Math.round(img.naturalHeight * scale));
									const canvas = document.createElement("canvas");
									canvas.width = w;
									canvas.height = h;
									const ctx2d = canvas.getContext("2d");
									if (ctx2d) {
										ctx2d.imageSmoothingEnabled = true;
										ctx2d.imageSmoothingQuality = "high";
										ctx2d.drawImage(img, 0, 0, w, h);
										resolve(canvas.toDataURL("image/png"));
									} else {
										resolve(String(reader.result || ""));
									}
								};
								img.onerror = () => resolve(String(reader.result || ""));
								img.src = String(reader.result || "");
							};
							reader.onerror = () => resolve("");
							reader.readAsDataURL(file);
						});
						if (!dataUrl) return;
						const resp = await fetch(\`/api/superagent-groups/rooms/\${encodeURIComponent(roomId)}\`, {
							method: "PUT",
							headers: { "content-type": "application/json" },
							body: JSON.stringify({ avatarUrl: dataUrl })
						});
						const data = await resp.json();
						if (data.ok) {
							st.updateFromApi({ ok: true, rooms: data.rooms || [] });
						}
					},
					enterGroupRoom(roomId, navHelpers) {
						const tabStore = globalThis.__dshBrowserTabsStore;
						const roomTabId = "__room__:" + roomId;
						if (tabStore) {
							tabStore.noTabsHomeMode = false;
							tabStore.closedIds.delete(roomTabId);
							if (!tabStore.order.includes(roomTabId)) tabStore.order.push(roomTabId);
						}
						st.activeRoomId = roomId;
						st.activeRoomMode = true;
						st.emit();
						st.syncServerActiveRoom(roomId);
						globalThis.__dshSelectMainPanel?.(null);
						if (navHelpers) {
							const { workspaces, startSession, open, list } = navHelpers;
							const rm = (st.rooms || []).find((r) => r.id === roomId);
							const title = rm ? rm.name : "群组协同会话";
							let mappedSid = st.roomSessionMap[roomId];
							const hasLiveList = list?.byId && Object.keys(list.byId).length > 0;
							if (mappedSid && !String(mappedSid).startsWith("__opt_tab_") && hasLiveList && !list.byId[mappedSid]) {
								st.unbindSession(mappedSid);
								mappedSid = void 0;
							}
							if (mappedSid && !tabStore?.closedIds?.has(mappedSid)) {
								if (tabStore?.optimisticTabs?.has(mappedSid)) {
									tabStore.noTabsHomeMode = false;
									tabStore.optimisticActiveId = mappedSid;
									tabStore.setCustomTitle?.(mappedSid, title);
									tabStore.emit(true);
									return;
								}
								st.bindSessionToRoom(mappedSid, roomId);
								if (tabStore) {
									tabStore.noTabsHomeMode = false;
									tabStore.optimisticActiveId = void 0;
									tabStore.activeSessionId = mappedSid;
									globalThis.__dshActiveSessionId = mappedSid;
									globalThis.__dshMainRetainedSessionId = mappedSid;
									tabStore.setCustomTitle?.(mappedSid, title);
									tabStore.emit(true);
								}
								open?.(mappedSid);
								return;
							}
							const defaultWsId = workspaces?.[0]?.workspaceId;
							if (tabStore?.noTabsHomeMode) {
								const standbyId = tabStore.homeStandbySessionId;
								if (standbyId && list?.byId?.[standbyId] && !st.getRoomForSession(standbyId)) {
									st.bindSessionToRoom(standbyId, roomId);
									tabStore.noTabsHomeMode = false;
									tabStore.homeStandbySessionId = void 0;
									tabStore.awaitingStandbySession = false;
									tabStore.optimisticActiveId = void 0;
									tabStore.activeSessionId = standbyId;
									globalThis.__dshActiveSessionId = standbyId;
									globalThis.__dshMainRetainedSessionId = standbyId;
									tabStore.setCustomTitle?.(standbyId, title);
									tabStore.emit(true);
									open?.(standbyId);
									return;
								}
							}
							if (globalThis.__dshCreateNewTab) {
								globalThis.__dshCreateNewTab(void 0, {
									title,
									roomId,
									workspaceId: defaultWsId
								});
								return;
							}
							if (defaultWsId && startSession) {
								startSession(defaultWsId);
							}
						}
					},
					async createRoomInSidebar(navHelpers) {
						st.groupExpanded = true;
						st.emit();
						const existingNames = new Set((st.rooms || []).map((r) => r.name));
						let idx = (st.rooms || []).length + 1;
						let defaultName = \`新建协同群 \${idx}\`;
						while (existingNames.has(defaultName)) {
							idx += 1;
							defaultName = \`新建协同群 \${idx}\`;
						}
						try {
							const resp = await fetch("/api/superagent-groups/rooms", {
								method: "POST",
								headers: { "content-type": "application/json" },
								body: JSON.stringify({
									name: defaultName,
									description: "多账户 Agent 与外部群机器人协同群",
									collaborationMode: "auto_relay",
									maxRelayHops: 2,
									agentIds: (st.agents || []).map((a) => a.id),
									connectorIds: (st.connectors || []).map((c) => c.id)
								})
							});
							const data = await resp.json();
							if (data.ok && data.room) {
								st.updateFromApi({ ok: true, rooms: data.rooms || [] });
								st.enterGroupRoom(data.room.id, navHelpers);
								return data.room;
							}
						} catch (_e) {}
						return null;
					},
					leaveGroupRoom() {
						if (st.activeRoomMode) {
							st.activeRoomMode = false;
							st.emit();
						}
						st.syncServerActiveRoom(null);
					},
					setGroupExpanded(expanded) {
						st.groupExpanded = expanded;
						st.emit();
					},
					setShowAddRoom(open) {
						st.showAddRoom = open;
						st.emit();
					},
					updateFromApi(data) {
						if (!data || !data.ok) return;
						if (Array.isArray(data.agents)) st.agents = data.agents;
						if (Array.isArray(data.rooms)) {
							st.rooms = data.rooms;
							const liveRoomIds = new Set(st.rooms.map((r) => r.id));
							let mapPruned = false;
							for (const rid of Object.keys(st.roomSessionMap || {})) {
								if (!liveRoomIds.has(rid)) {
									const sid = st.roomSessionMap[rid];
									delete st.roomSessionMap[rid];
									if (sid && st.sessionRoomMap[sid] === rid) delete st.sessionRoomMap[sid];
									mapPruned = true;
								}
							}
							if (mapPruned) st.persistRoomSessionMap();
							if (st.rooms.length > 0 && !st.rooms.some((r) => r.id === st.activeRoomId)) {
								st.activeRoomId = st.rooms[0].id;
							}
						}
						if (Array.isArray(data.connectors)) st.connectors = data.connectors;
						st.loaded = true;
						st.emit();
					},
					async load() {
						if (st.loading) return;
						st.loading = true;
						try {
							const resp = await fetch("/api/superagent-groups");
							if (resp.ok) {
								const data = await resp.json();
								st.updateFromApi(data);
							}
						} catch (_e) {
						} finally {
							st.loading = false;
						}
					}
				};
				globalThis.__dshGroupHubStore = st;
			}
			return globalThis.__dshGroupHubStore;
		}
		function DshWorkspaceGroupsAndScheduleSection({ usePanelInfo, workspaces, startSession, open, list }) {
			const store = getDshGroupHubStore();
			const rev = (0, react.useSyncExternalStore)(store.subscribe, store.getSnapshot);
			const tabStore = typeof getDshBrowserTabsStore === "function" ? getDshBrowserTabsStore() : globalThis.__dshBrowserTabsStore;
			const tabRev = (0, react.useSyncExternalStore)(
				(cb) => (tabStore && typeof tabStore.subscribe === "function" ? tabStore.subscribe(cb) : () => {}),
				() => (tabStore && typeof tabStore.getSnapshot === "function" ? tabStore.getSnapshot() : 0)
			);
			void rev;
			void tabRev;
			const [editingRoomId, setEditingRoomId] = (0, react.useState)(null);
			const [editingRoomName, setEditingRoomName] = (0, react.useState)("");
			const [avatarTargetRoomId, setAvatarTargetRoomId] = (0, react.useState)(null);
			const [roomDrag, setRoomDrag] = (0, react.useState)(null);
			const suppressRoomClickRef = (0, react.useRef)(false);
			const sidebarAvatarInputRef = (0, react.useRef)(null);

			(0, react.useEffect)(() => {
				if (!store.loaded) store.load();
			}, [store]);
			const activePanelId = usePanelInfo ? usePanelInfo((info) => info.activePanelId) : null;
			const isScheduleActive = activePanelId === "schedules";
			const isGroupHubActive = activePanelId === "dsh-group-hub";
			const isMainChatActive = activePanelId === null;
			const rooms = (store.rooms || []).filter((rm) => rm && rm.id && !tabStore?.closedIds?.has("__room__:" + rm.id));
			const groupExpanded = store.groupExpanded;

			const commitSidebarRoomRename = async (roomId, val) => {
				setEditingRoomId(null);
				const trimmed = (val ?? "").trim();
				if (!trimmed) return;
				await store.renameRoom?.(roomId, trimmed);
			};

			const onSidebarAvatarChange = async (e) => {
				const file = e.target.files?.[0];
				e.target.value = "";
				if (!file || !avatarTargetRoomId) return;
				await store.uploadRoomAvatarFile?.(avatarTargetRoomId, file);
			};

			const cancelSidebarGroupRoom = (roomId) => {
				const roomTabId = "__room__:" + roomId;
				if (typeof globalThis.__dshCloseTab === "function") {
					globalThis.__dshCloseTab(roomTabId);
					return;
				}
				store.removeRoomOptimistic?.(roomId);
			};

			const startRoomPointerDown = (e, roomId) => {
				if (e.button !== 0 || editingRoomId !== null) return;
				const targetEl = e.target;
				if (targetEl instanceof HTMLElement && (targetEl.closest("button") || targetEl.closest("input"))) return;
				const rowEl = e.currentTarget;
				const containerEl = rowEl && rowEl.parentElement;
				if (!(rowEl instanceof HTMLElement) || !(containerEl instanceof HTMLElement)) return;
				suppressRoomClickRef.current = false;
				let startY = e.clientY;
				let lastY = e.clientY;
				let moved = false;
				const pointerId = e.pointerId;

				const animateRoomFlip = (beforeTops) => {
					requestAnimationFrame(() => {
						const afterNodes = Array.from(containerEl.querySelectorAll('[data-testid^="workspace-group-room-"]'));
						const movedNodes = [];
						for (const node of afterNodes) {
							const nid = node.getAttribute("data-room-id");
							if (!nid || nid === roomId) continue;
							const prevTop = beforeTops.get(nid);
							if (typeof prevTop !== "number") continue;
							const nextTop = node.getBoundingClientRect().top;
							const delta = prevTop - nextTop;
							if (Math.abs(delta) > 0.5) {
								node.style.transition = "none";
								node.style.transform = \`translate3d(0, \${Math.round(delta)}px, 0)\`;
								movedNodes.push(node);
							}
						}
						if (movedNodes.length > 0) {
							void containerEl.offsetHeight;
							requestAnimationFrame(() => {
								for (const node of movedNodes) {
									node.style.transition = "transform 200ms cubic-bezier(0.22, 1, 0.36, 1)";
									node.style.transform = "translate3d(0, 0px, 0)";
								}
								setTimeout(() => {
									for (const node of movedNodes) {
										node.style.transition = "";
										node.style.transform = "";
									}
								}, 220);
							});
						}
					});
				};

				const onPointerMove = (moveEvent) => {
					const rawDy = moveEvent.clientY - startY;
					const dirY = moveEvent.clientY - lastY;
					lastY = moveEvent.clientY;
					if (!moved && Math.abs(rawDy) < 5) return;
					if (!moved) {
						moved = true;
						suppressRoomClickRef.current = true;
						document.body.setAttribute("data-dsh-folder-drag-active", "true");
						try { rowEl.setPointerCapture(pointerId); } catch (_e) {}
					}
					const visibleList = (store.rooms || []).filter((r) => r && r.id && !tabStore?.closedIds?.has("__room__:" + r.id));
					const curIdx = visibleList.findIndex((r) => r.id === roomId);
					if (curIdx !== -1 && visibleList.length > 1 && dirY !== 0) {
						const siblings = Array.from(containerEl.querySelectorAll('[data-testid^="workspace-group-room-"]'));
						const rowRect = rowEl.getBoundingClientRect();
						let targetIdx = curIdx;
						if (dirY > 0 && curIdx < siblings.length - 1) {
							const nextNode = siblings[curIdx + 1];
							const nextRect = nextNode.getBoundingClientRect();
							if (rowRect.bottom > nextRect.top + nextRect.height / 2 + 2) {
								targetIdx = curIdx + 1;
							}
						} else if (dirY < 0 && curIdx > 0) {
							const prevNode = siblings[curIdx - 1];
							const prevRect = prevNode.getBoundingClientRect();
							if (rowRect.top < prevRect.top + prevRect.height / 2 - 2) {
								targetIdx = curIdx - 1;
							}
						}
						if (targetIdx !== curIdx) {
							const beforeTops = new Map();
							for (const node of siblings) {
								const nid = node.getAttribute("data-room-id");
								if (nid) beforeTops.set(nid, node.getBoundingClientRect().top);
							}
							const nextIds = visibleList.map((r) => r.id);
							const [movedId] = nextIds.splice(curIdx, 1);
							nextIds.splice(targetIdx, 0, movedId);
							const shift = (targetIdx - curIdx) * (rowEl.offsetHeight + 2);
							startY += shift;
							store.reorderRoomsOptimistic?.(nextIds);
							animateRoomFlip(beforeTops);
							setRoomDrag({ roomId, dy: moveEvent.clientY - startY });
							return;
						}
					}
					const maxUp = -(curIdx * (rowEl.offsetHeight + 2) + 6);
					const maxDown = ((visibleList.length - 1 - curIdx) * (rowEl.offsetHeight + 2) + 6);
					const clampedDy = Math.max(maxUp, Math.min(maxDown, rawDy));
					setRoomDrag({ roomId, dy: clampedDy });
				};

				const finishPointer = () => {
					window.removeEventListener("pointermove", onPointerMove);
					window.removeEventListener("pointerup", finishPointer);
					window.removeEventListener("pointercancel", finishPointer);
					window.removeEventListener("blur", finishPointer);
					document.body.removeAttribute("data-dsh-folder-drag-active");
					if (moved) {
						rowEl.setAttribute("data-dsh-room-settling", "true");
						setRoomDrag(null);
						setTimeout(() => {
							rowEl.removeAttribute("data-dsh-room-settling");
							suppressRoomClickRef.current = false;
						}, 190);
					}
				};

				window.addEventListener("pointermove", onPointerMove);
				window.addEventListener("pointerup", finishPointer);
				window.addEventListener("pointercancel", finishPointer);
				window.addEventListener("blur", finishPointer);
			};

			return (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, {
				children: [
					(0, react_jsx_runtime.jsx)("input", {
						ref: sidebarAvatarInputRef,
						type: "file",
						accept: "image/*",
						style: { display: "none" },
						onChange: onSidebarAvatarChange
					}),
					(0, react_jsx_runtime.jsx)("div", {
						className: WorkspaceBrowser_module_css_default.groupSection,
						"data-testid": "workspace-automation-section",
						"data-dsh-folder-key": "automation",
						children: (0, react_jsx_runtime.jsxs)("div", {
							role: "treeitem",
							tabIndex: 0,
							"data-testid": "workspace-automation-row",
							"data-dsh-tip-title": "自动化任务 (Schedules)",
							"data-dsh-tip": "点击进入定时与事件驱动自动化任务面板，配置周期性巡检、自动构建与无人值守 Agent 作业；支持上下拖动调整文件夹排序。",
							"data-dsh-tip-tag": isScheduleActive ? "当前面板" : "点击进入 · 可拖动",
							"aria-selected": isScheduleActive,
							className: clsx(Rows_module_css_default.projectRow, isScheduleActive && Rows_module_css_default.selected),
							onClick: () => {
								store.leaveGroupRoom?.();
								globalThis.__dshSelectMainPanel?.("schedules");
							},
							onKeyDown: (e) => {
								if (e.key === "Enter" || e.key === " ") {
									e.preventDefault();
									store.leaveGroupRoom?.();
									globalThis.__dshSelectMainPanel?.("schedules");
								}
							},
							children: [
								(0, react_jsx_runtime.jsxs)("span", {
									className: Rows_module_css_default.slot,
									children: [
										(0, react_jsx_runtime.jsx)("span", {
											className: Rows_module_css_default.folder,
											children: (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives_client.IconFolderCloseRegular, {})
										}),
										(0, react_jsx_runtime.jsx)("span", {
											className: clsx(Rows_module_css_default.chevron, isScheduleActive && Rows_module_css_default.arrowOpen),
											children: (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives_client.IconTriangleRightFillRegular, {})
										})
									]
								}),
								(0, react_jsx_runtime.jsx)("span", {
									className: Rows_module_css_default.projectText,
									children: (0, react_jsx_runtime.jsx)("span", {
										className: Rows_module_css_default.title,
										children: "自动化任务"
									})
								}),
								(0, react_jsx_runtime.jsx)("span", {
									className: Rows_module_css_default.rowActions,
									onClick: (e) => e.stopPropagation(),
									children: (0, react_jsx_runtime.jsx)("button", {
										type: "button",
										className: Rows_module_css_default.iconButton,
										"aria-label": "打开自动化任务",
										"data-dsh-tip-title": "打开自动化任务配置",
										"data-dsh-tip": "进入定时自动化任务面板，创建或管理无人值守执行计划。",
										"data-dsh-tip-tag": "自动化",
										title: "打开自动化任务",
										onClick: () => {
											store.leaveGroupRoom?.();
											globalThis.__dshSelectMainPanel?.("schedules");
										},
										children: (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives_client.IconNewChatOutlineRegular, {})
									})
								})
							]
						})
					}),
					(0, react_jsx_runtime.jsxs)("div", {
						className: WorkspaceBrowser_module_css_default.groupSection,
						"data-testid": "workspace-groups-section",
						"data-dsh-folder-key": "groups",
						children: [
							(0, react_jsx_runtime.jsxs)("div", {
								role: "treeitem",
								tabIndex: 0,
								"data-testid": "workspace-groups-folder",
								"data-dsh-tip-title": \`多 Agent 协同群组（共 \${rooms.length} 个群）\`,
								"data-dsh-tip": "点击展开或折叠协同群组列表，支持上下拖动调整文件夹排序；可在群内组织跨账户 Agent、外部机器人与队友 DSH 联机协作。",
								"data-dsh-tip-tag": groupExpanded ? "已展开 · 可拖动" : "点击展开 · 可拖动",
								"aria-expanded": groupExpanded,
								className: clsx(Rows_module_css_default.projectRow),
								onClick: () => {
									store.setGroupExpanded(!groupExpanded);
								},
								onKeyDown: (e) => {
									if (e.key === "Enter" || e.key === " ") {
										e.preventDefault();
										store.setGroupExpanded(!groupExpanded);
									}
								},
								children: [
									(0, react_jsx_runtime.jsxs)("span", {
										className: Rows_module_css_default.slot,
										children: [
											(0, react_jsx_runtime.jsx)("span", {
												className: Rows_module_css_default.folder,
												children: groupExpanded
													? (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives_client.IconFolderOpenRegular, {})
													: (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives_client.IconFolderCloseRegular, {})
											}),
											(0, react_jsx_runtime.jsx)("span", {
												className: clsx(Rows_module_css_default.chevron, groupExpanded && Rows_module_css_default.arrowOpen),
												children: (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives_client.IconTriangleRightFillRegular, {})
											})
										]
									}),
									(0, react_jsx_runtime.jsx)("span", {
										className: Rows_module_css_default.projectText,
										children: (0, react_jsx_runtime.jsx)("span", {
											className: Rows_module_css_default.title,
											children: "群组"
										})
									}),
									(0, react_jsx_runtime.jsx)("span", {
										className: Rows_module_css_default.rowActions,
										onClick: (e) => e.stopPropagation(),
										children: (0, react_jsx_runtime.jsx)("button", {
											type: "button",
											className: Rows_module_css_default.iconButton,
											"data-testid": "workspace-groups-add-btn",
											"aria-label": "新建群组",
											"data-dsh-tip-title": "新建多 Agent 协同群组",
											"data-dsh-tip": "立即创建一个新的跨账户 Agent 与外部群机器人协同群聊，并自动进入该群组对话界面。",
											"data-dsh-tip-tag": "新建群组",
											title: "新建群组",
											onClick: async (e) => {
												e.stopPropagation();
												await store.createRoomInSidebar({ workspaces, startSession, open, list });
											},
											children: (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives_client.IconNewChatOutlineRegular, {})
										})
									})
								]
							}),
							groupExpanded && rooms.map((rm) => {
								const isRoomSelected = (isGroupHubActive || (isMainChatActive && store.activeRoomMode)) && store.activeRoomId === rm.id;
								const isEditingThis = editingRoomId === rm.id;
								const isDraggingRoom = roomDrag?.roomId === rm.id;
								const cols = store.buildRoomMemberColumns ? store.buildRoomMemberColumns(rm) : { leftText: "", rightText: "", agentCount: (rm.agentIds || []).length, botCount: (rm.connectorIds || []).length };
								const agentCount = cols.agentCount;
								const botCount = cols.botCount;
								const memberSummaryText = \`该群组目前成员有 \${agentCount} Agent \${botCount} Bot\`;
								const statusFootText = "状态：活跃(正常沟通) · 爆发小宇宙(正在做事) · 休眠(连续3轮无回复) · 失去联系(掉线)";
								return (0, react_jsx_runtime.jsxs)("div", {
									role: "treeitem",
									tabIndex: 0,
									"data-testid": \`workspace-group-room-\${rm.id}\`,
									"data-room-id": rm.id,
									"data-dsh-room-dragging": isDraggingRoom ? "true" : void 0,
									"data-dsh-tip-title": rm.name,
									"data-dsh-tip": memberSummaryText,
									"data-dsh-tip-tag": "",
									"data-dsh-tip-left-head": \`Agent (\${agentCount})\`,
									"data-dsh-tip-right-head": \`Bot (\${botCount})\`,
									"data-dsh-tip-left": cols.leftText,
									"data-dsh-tip-right": cols.rightText,
									"data-dsh-tip-foot": statusFootText,
									"aria-selected": isRoomSelected,
									style: isDraggingRoom ? { transform: \`translate3d(0px, \${roomDrag.dy}px, 0px)\` } : void 0,
									className: clsx(Rows_module_css_default.sessionRow, isRoomSelected && Rows_module_css_default.selected),
									onPointerDown: (e) => startRoomPointerDown(e, rm.id),
									onClick: () => {
										if (isEditingThis || suppressRoomClickRef.current) return;
										store.enterGroupRoom(rm.id, { workspaces, startSession, open, list });
									},
									onKeyDown: (e) => {
										if (isEditingThis) return;
										if (e.key === "Enter" || e.key === " ") {
											e.preventDefault();
											store.enterGroupRoom(rm.id, { workspaces, startSession, open, list });
										}
									},
									children: [
										(0, react_jsx_runtime.jsx)("span", {
											className: Rows_module_css_default.slot,
											"data-testid": \`sidebar-group-avatar-\${rm.id}\`,
											"data-dsh-tip-title": \`更换「\${rm.name}」群头像\`,
											"data-dsh-tip": "双击打开本地资源管理器选择图片更换该群头像，自动等比例缩放至合适尺寸。",
											"data-dsh-tip-tag": "",
											title: "双击更换群头像",
											onDoubleClick: (e) => {
												e.stopPropagation();
												setAvatarTargetRoomId(rm.id);
												sidebarAvatarInputRef.current?.click();
											},
											children: rm.avatarUrl ? (0, react_jsx_runtime.jsx)("img", {
												src: rm.avatarUrl,
												alt: rm.name,
												style: {
													width: 16,
													height: 16,
													borderRadius: 4,
													objectFit: "contain",
													display: "inline-block"
												}
											}) : null
										}),
										isEditingThis ? (0, react_jsx_runtime.jsx)("input", {
											type: "text",
											"data-testid": \`sidebar-group-rename-input-\${rm.id}\`,
											className: "dsh-ghub-input",
											autoFocus: true,
											style: { height: 22, fontSize: 12, padding: "0 6px" },
											value: editingRoomName,
											onClick: (e) => e.stopPropagation(),
											onDoubleClick: (e) => e.stopPropagation(),
											onPointerDown: (e) => e.stopPropagation(),
											onFocus: (e) => e.currentTarget.select(),
											onChange: (e) => setEditingRoomName(e.target.value),
											onKeyDown: (e) => {
												e.stopPropagation();
												if (e.key === "Enter") {
													e.preventDefault();
													commitSidebarRoomRename(rm.id, editingRoomName);
												} else if (e.key === "Escape") {
													e.preventDefault();
													setEditingRoomId(null);
												}
											},
											onBlur: () => commitSidebarRoomRename(rm.id, editingRoomName)
										}) : (0, react_jsx_runtime.jsx)("span", {
											className: Rows_module_css_default.title,
											"data-testid": \`sidebar-group-title-\${rm.id}\`,
											"data-dsh-tip-title": rm.name,
											"data-dsh-tip": memberSummaryText,
											"data-dsh-tip-tag": "",
											"data-dsh-tip-left-head": \`Agent (\${agentCount})\`,
											"data-dsh-tip-right-head": \`Bot (\${botCount})\`,
											"data-dsh-tip-left": cols.leftText,
											"data-dsh-tip-right": cols.rightText,
											"data-dsh-tip-foot": statusFootText,
											onDoubleClick: (e) => {
												e.stopPropagation();
												setEditingRoomName(rm.name);
												setEditingRoomId(rm.id);
											},
											children: rm.name
										}),
										(0, react_jsx_runtime.jsx)("span", {
											className: clsx(Rows_module_css_default.rowResting, "dsh-sidebar-group-stats"),
											"data-testid": \`sidebar-group-stats-\${rm.id}\`,
											"data-dsh-tip-title": rm.name,
											"data-dsh-tip": memberSummaryText,
											"data-dsh-tip-tag": "",
											"data-dsh-tip-left-head": \`Agent (\${agentCount})\`,
											"data-dsh-tip-right-head": \`Bot (\${botCount})\`,
											"data-dsh-tip-left": cols.leftText,
											"data-dsh-tip-right": cols.rightText,
											"data-dsh-tip-foot": statusFootText,
											children: (0, react_jsx_runtime.jsx)("span", {
												className: clsx(Rows_module_css_default.time, Rows_module_css_default.timestamp),
												children: \`\${agentCount}A·\${botCount}B\`
											})
										}),
										(0, react_jsx_runtime.jsx)("span", {
											className: clsx(Rows_module_css_default.rowActions, "dsh-sidebar-group-actions"),
											onClick: (e) => e.stopPropagation(),
											onPointerDown: (e) => e.stopPropagation(),
											children: (0, react_jsx_runtime.jsx)("button", {
												type: "button",
												className: Rows_module_css_default.iconButton,
												"data-testid": \`sidebar-group-close-\${rm.id}\`,
												"aria-label": \`取消会话 \${rm.name}\`,
												title: \`取消会话 \${rm.name}\`,
												onClick: (e) => {
													e.stopPropagation();
													cancelSidebarGroupRoom(rm.id);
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
														strokeWidth: "1.4",
														strokeLinecap: "round"
													})
												})
											})
										})
									]
								}, rm.id);
							})
						]
					})
				]
			});
		}`;

  if (content.includes('function DshWorkspaceGroupsAndScheduleSection(')) {
    content = rep(content,
      /\t\tfunction getDshGroupHubStore\(\) \{[\s\S]*?\n\t\t\}\nfunction SessionTree\(/,
      `${workspaceGroupsSectionCode}\nfunction SessionTree(`,
    );
  } else {
    content = rep(content,
      'function SessionTree(',
      `${workspaceGroupsSectionCode}\nfunction SessionTree(`,
    );
  }

  content = rep(content,
    /children:\[groups\.length===0&&\(0,react_jsx_runtime\.jsx\)\(EmptySessions,\{rowState,onLeaveArchivedOnly,t\}\),groupRows\]/,
    `children: [groups.length === 0 && (0, react_jsx_runtime.jsx)(EmptySessions, {
						rowState,
						onLeaveArchivedOnly,
						t
					}), groupRows, (0, react_jsx_runtime.jsx)(DshWorkspaceGroupsAndScheduleSection, { usePanelInfo, workspaces, startSession, open, list })]`,
  );

  writePatchFile('client-ui-workspace', filePath, content, [
    'function __dshMainSessionId(',
    'globalThis.__dshSelectMainPanel =',
    'function DshWorkspaceGroupsAndScheduleSection(',
  ], tracker);
}

function patchAgentPresetClient(rootDir: string): void {
  const filePath = path.join(
    rootDir,
    'node_modules',
    '@deepseek-ai',
    'dsh-client-ui-agent-preset',
    'lib',
    'client.js',
  );
  if (!fs.existsSync(filePath)) {
    markMissing('client-ui-agent-preset', filePath);
    return;
  }
  let content = fs.readFileSync(filePath, 'utf8');
  if (content.includes('.dsh-preset-oval-thumb:active{cursor:grabbing!important}')) {
    markApplied('client-ui-agent-preset', filePath);
    return;
  }
  const { rep, tracker } = makeDshRep();

  // 1. Keep AgentPresetSeat mounted across session retain transitions while preserving hook call order
  content = rep(content,
    /const main=useSessionRetainInfo\(info=>sessionId===void 0\|\|\(info\?\.retainedBy\.mainView\?\?0\)>0\);/,
    `useSessionRetainInfo((info) => sessionId === void 0 || (info?.retainedBy.mainView ?? 0) > 0);\n\t\t\tconst main = true;`,
  );

  // 1b. Attach custom oval warm-orange-accented scrollbar inside the AgentPresetSeat dropdown menu when open
  content = rep(content,
    // alpha.4 native form has no `sessionId` in the deps array, but
    // applyDshUpstreamSync (which runs before these patches) rewrites the same
    // line to re-add it. Accept both so order never matters.
    /\(0,react\.useEffect\)\(\(\)=>\{setOpen\(false\)\},\[developerTools,options\.length(?:,sessionId)?\]\);/,
    // 2026-12-16（0.3.0 升级）：0.3.0 的 PresetPicker 作用域没有 sessionId 变量
    // （旧 alpha.4 同步层曾把它加进依赖数组），依赖数组去掉 sessionId 防止
    // ReferenceError 崩掉 hero 的 preset 槽位。
    `(0, react.useEffect)(() => {
				setOpen(false);
			}, [developerTools, options.length]);
			(0, react.useEffect)(() => {
				if (!open || options.length === 0 || typeof document === "undefined") return;
				let cleanups = [];
				const rafId = window.requestAnimationFrame(() => {
					// 2026-12-16（0.3.0 升级）：菜单类名从 cubgiG_* 换成 hRNjzW_*，
					// 旧选择器失配导致椭圆滚动条静默失效；追加带 viewport 的 menu 兜底。
					const menu = document.querySelector('div[role="menu"]:has(.cubgiG_item)')
						|| document.querySelector('div[role="menu"]:has([role="presentation"])');
					const vp = menu ? menu.querySelector('[role="presentation"]') : null;
					if (!menu || !vp) return;
					let rail = menu.querySelector(".dsh-preset-oval-scrollbar");
					if (!rail) {
						rail = document.createElement("div");
						rail.className = "dsh-preset-oval-scrollbar";
						rail.setAttribute("data-testid", "preset-oval-scrollbar");
						const thumbEl = document.createElement("div");
						thumbEl.className = "dsh-preset-oval-thumb";
						thumbEl.setAttribute("data-testid", "preset-oval-thumb");
						rail.appendChild(thumbEl);
						menu.appendChild(rail);
					}
					const thumb = rail.querySelector(".dsh-preset-oval-thumb");
					if (!thumb) return;
					const syncThumb = () => {
						const { scrollTop, scrollHeight, clientHeight } = vp;
						if (scrollHeight <= clientHeight + 2) {
							rail.style.opacity = "0";
							rail.style.pointerEvents = "none";
							return;
						}
						rail.style.opacity = "1";
						rail.style.pointerEvents = "auto";
						const trackH = rail.clientHeight || Math.max(80, clientHeight - 20);
						const ratio = clientHeight / Math.max(1, scrollHeight);
						const thumbH = Math.max(40, Math.min(trackH - 8, Math.round(trackH * ratio)));
						const maxScroll = Math.max(1, scrollHeight - clientHeight);
						const maxTop = Math.max(0, trackH - thumbH);
						const top = Math.round((scrollTop / maxScroll) * maxTop);
						thumb.style.height = thumbH + "px";
						thumb.style.transform = "translateY(" + top + "px)";
					};
					syncThumb();
					vp.addEventListener("scroll", syncThumb, { passive: true });
					let dragState = null;
					const onPointerDown = (e) => {
						e.preventDefault();
						e.stopPropagation();
						const rect = rail.getBoundingClientRect();
						const thumbRect = thumb.getBoundingClientRect();
						if (e.target === thumb) {
							dragState = { startY: e.clientY, startScroll: vp.scrollTop };
							try { thumb.setPointerCapture(e.pointerId); } catch (_e) {}
						} else {
							const clickOffset = e.clientY - rect.top - thumbRect.height / 2;
							const maxTop = Math.max(1, rect.height - thumbRect.height);
							const ratio = Math.max(0, Math.min(1, clickOffset / maxTop));
							vp.scrollTop = ratio * (vp.scrollHeight - vp.clientHeight);
							dragState = { startY: e.clientY, startScroll: vp.scrollTop };
						}
					};
					const onPointerMove = (e) => {
						if (!dragState) return;
						const rect = rail.getBoundingClientRect();
						const thumbRect = thumb.getBoundingClientRect();
						const maxTop = Math.max(1, rect.height - thumbRect.height);
						const maxScroll = Math.max(1, vp.scrollHeight - vp.clientHeight);
						const dy = e.clientY - dragState.startY;
						vp.scrollTop = dragState.startScroll + (dy / maxTop) * maxScroll;
					};
					const onPointerUp = () => {
						dragState = null;
					};
					rail.addEventListener("pointerdown", onPointerDown);
					window.addEventListener("pointermove", onPointerMove);
					window.addEventListener("pointerup", onPointerUp);
					cleanups.push(() => {
						vp.removeEventListener("scroll", syncThumb);
						rail.removeEventListener("pointerdown", onPointerDown);
						window.removeEventListener("pointermove", onPointerMove);
						window.removeEventListener("pointerup", onPointerUp);
					});
				});
				return () => {
					window.cancelAnimationFrame(rafId);
					cleanups.forEach((fn) => fn());
				};
			}, [open, options.length]);`,
  );

  // 2. Seed AgentPresetSeatController synchronously from a shared roster cache so switching tabs never unmounts/flashes "标准模式"
  content = rep(content,
    /const INITIAL\$1=\{options:\[\],current:``,error:null,busy:false,introduce:false\};const UNCHANGED=\{kind:`unchanged`\};var AgentPresetSeatController=class\{[\s\S]*?\}\};(?=function presetOf\()/,
    `function getDshAgentPresetSeatCache() {
			if (!globalThis.__dshAgentPresetSeatCache) {
				globalThis.__dshAgentPresetSeatCache = {
					options: [{ id: "standard" }, { id: "ptc" }, { id: "minimal" }, { id: "cordis" }],
					fallback: "standard"
				};
			}
			return globalThis.__dshAgentPresetSeatCache;
		}
		const INITIAL$1 = {
			options: [{ id: "standard" }, { id: "ptc" }, { id: "minimal" }, { id: "cordis" }],
			current: "standard",
			error: null,
			busy: false,
			introduce: false
		};
		const UNCHANGED = { kind: "unchanged" };
		/** Stages the next session's preset and applies it when one appears. */
		var AgentPresetSeatController = class {
			ctx;
			currentSession;
			staged;
			/** Chip snapshot the renderer subscribes to. */
			store;
			/**
			* The Host-effective default, so a consumed stage can fall back to it without
			* re-reading the roster.
			*/
			fallback = "standard";
			/** Only the newest roster read may publish after overlapping refreshes. */
			loadGeneration = 0;
			/** Completion of the active Host selection; Settings choices wait before staging. */
			pendingSelection;
			constructor(ctx, currentSession, staged = {
				id: void 0,
				introduce: false
			}) {
				this.ctx = ctx;
				this.currentSession = currentSession;
				this.staged = staged;
				const cache = getDshAgentPresetSeatCache();
				this.fallback = cache.fallback || "standard";
				let initialSession;
				try {
					initialSession = this.currentSession?.();
				} catch (_e) {}
				const initialCurrent = this.staged.id ?? (initialSession === void 0 ? this.fallback : presetOf(initialSession) ?? this.fallback);
				this.store = (0, _deepseek_ai_dsh_client_store.createSnapshotStore)({
					options: cache.options,
					current: initialCurrent || "standard",
					error: null,
					busy: false,
					introduce: false
				});
			}
			set(patch) {
				this.store.set({
					...this.store.getSnapshot(),
					...patch
				});
			}
			clearStage() {
				this.staged.id = void 0;
				this.staged.introduce = false;
			}
			async load() {
				const generation = ++this.loadGeneration;
				const roster = await readRoster(this.ctx);
				if (generation !== this.loadGeneration) return;
				const error = this.store.getSnapshot().error;
				if (!roster.ok) {
					if (typeof error !== "object" || error === null) this.set({ error: roster.error });
					return;
				}
				const { presets } = roster.value;
				const nextOptions = presetOptions(presets);
				const nextFallback = presets.find((preset) => preset.isDefault)?.id ?? presets[0]?.id ?? "standard";
				const cache = getDshAgentPresetSeatCache();
				if (nextOptions.length > 0) cache.options = nextOptions;
				if (nextFallback) cache.fallback = nextFallback;
				this.fallback = cache.fallback || "standard";
				const session = this.currentSession();
				const snap = this.store.getSnapshot();
				const nextCurrent = this.staged.id ?? (session === void 0 ? this.fallback : presetOf(session) ?? (snap.current || this.fallback));
				const nextError = typeof error === "object" ? error : null;
				const nextIntroduce = this.staged.introduce;
				const effectiveOptions = nextOptions.length > 0 ? nextOptions : cache.options;
				const sameOptions = snap.options.length === effectiveOptions.length && snap.options.every((opt, i) => opt.id === effectiveOptions[i]?.id && opt.name === effectiveOptions[i]?.name && opt.description === effectiveOptions[i]?.description);
				if (!sameOptions || snap.current !== nextCurrent || snap.error !== nextError || snap.introduce !== nextIntroduce) {
					this.set({
						options: effectiveOptions,
						current: nextCurrent,
						error: nextError,
						introduce: nextIntroduce
					});
				}
				await this.apply();
			}
			async select(id) {
				if (this.store.getSnapshot().busy) return UNCHANGED;
				this.stage(id);
				return await this.apply();
			}
			stage(id, introduce = false) {
				this.staged.id = id;
				this.staged.introduce = introduce;
				this.set({
					current: id,
					error: null,
					introduce
				});
			}
			dismissRefusal(refusal) {
				if (refusal !== null && typeof refusal === "object" && this.store.getSnapshot().error === refusal) this.set({ error: refusal.reason });
			}
			blankSessionId() {
				const session = this.currentSession();
				return session?.blank === true ? session.id : void 0;
			}
			async syncBlankSession(expectedSessionId, id) {
				while (this.pendingSelection !== void 0) await this.pendingSelection;
				const session = this.currentSession();
				if (session === void 0 || !session.blank || session.id !== expectedSessionId) return void 0;
				this.stage(id);
				const outcome = await this.apply();
				return outcome.kind === "refused" ? outcome.reason : void 0;
			}
			introduced() {
				if (!this.store.getSnapshot().introduce) return;
				this.staged.introduce = false;
				this.set({ introduce: false });
			}
			async apply() {
				if (this.store.getSnapshot().busy) return UNCHANGED;
				const staged = this.staged.id;
				const session = this.currentSession();
				const fallbackId = this.fallback || getDshAgentPresetSeatCache().fallback || "standard";
				if (staged === void 0) {
					const snapCurrent = this.store.getSnapshot().current;
					const current = session === void 0 ? (snapCurrent || fallbackId) : (presetOf(session) ?? (snapCurrent || fallbackId));
					if (current && current !== snapCurrent) this.set({ current });
					return UNCHANGED;
				}
				if (session === void 0) return { kind: "staged" };
				if (!session.blank || presetOf(session) === staged) {
					this.clearStage();
					return UNCHANGED;
				}
				const completion = Promise.withResolvers();
				this.pendingSelection = completion.promise;
				this.clearStage();
				const refuse = (reason) => {
					this.set({
						error: {
							reason,
							preset: this.store.getSnapshot().options.find((option) => option.id === staged) ?? { id: staged }
						},
						current: this.staged.id ?? presetOf(session) ?? fallbackId
					});
					return {
						kind: "refused",
						reason
					};
				};
				try {
					this.set({
						busy: true,
						error: null
					});
					const result = await this.ctx.remote.agentPresets.select(session.id, staged);
					if (!result.ok) {
						const { error } = result;
						return refuse("reason" in error.details && typeof error.details.reason === "string" ? error.details.reason : error.message);
					}
					this.set({ current: this.staged.id ?? result.value });
					return result.value === staged ? { kind: "applied" } : UNCHANGED;
				} catch (error) {
					return refuse(error instanceof Error ? error.message : String(error));
				} finally {
					this.pendingSelection = void 0;
					this.set({ busy: false });
					completion.resolve(void 0);
				}
			}
		};`,
  );

  content = rep(content,
    /ctx\.sessions\.retainInfo\(binding\.sessionId\)\.getSnapshot\(\)\.retainedBy\.mainView\?\?0/,
    '(ctx.sessions.retainInfo?.(binding.sessionId)?.getSnapshot?.()?.retainedBy?.mainView ?? summary.retainedBy?.mainView ?? (globalThis.__dshMainRetainedSessionId === binding.sessionId ? 1 : 0))',
  );

  const agentPresetScrollCss =
    'div[role="menu"]:has(.cubgiG_item){position:fixed!important;max-height:min(280px,var(--dsh-anchored-max-height,280px))!important;width:320px!important;max-width:min(320px,calc(100vw - 24px))!important;overflow:hidden!important;display:flex!important;flex-direction:column!important;border-radius:18px!important;padding:6px 4px 6px 6px!important}' +
    'div[role="menu"]:has(.cubgiG_item) > [role="presentation"]{flex:1 1 auto!important;min-height:0!important;max-height:calc(min(280px,var(--dsh-anchored-max-height,280px)) - 12px)!important;overflow-y:auto!important;overflow-x:hidden!important;overscroll-behavior:contain!important;scrollbar-width:none!important;-ms-overflow-style:none!important;padding-right:14px!important}' +
    'div[role="menu"]:has(.cubgiG_item) > [role="presentation"]::-webkit-scrollbar{display:none!important;width:0!important;height:0!important}' +
    '.dsh-preset-oval-scrollbar{position:absolute!important;top:10px!important;bottom:10px!important;right:5px!important;width:8px!important;border-radius:9999px!important;background:rgba(255,106,43,0.08)!important;box-shadow:inset 0 1px 2px rgba(255,106,43,0.10),inset 0 0 0 0.5px rgba(255,106,43,0.14)!important;z-index:10!important;cursor:pointer!important;user-select:none!important;transition:background .18s ease,box-shadow .18s ease!important}' +
    '.dsh-preset-oval-thumb{position:absolute!important;top:0!important;left:0!important;width:100%!important;min-height:36px!important;border-radius:9999px!important;background-color:rgba(255,106,43,0.34)!important;background-image:linear-gradient(180deg,rgba(255,158,108,0.48) 0%,rgba(255,106,43,0.68) 50%,rgba(255,158,108,0.48) 100%)!important;border:1px solid rgba(255,255,255,0.72)!important;box-shadow:0 2px 6px rgba(255,106,43,0.24),inset 0 1px 1.5px rgba(255,255,255,0.75)!important;box-sizing:border-box!important;cursor:grab!important;transition:background .15s ease,box-shadow .15s ease,border-color .15s ease!important}' +
    '.dsh-preset-oval-scrollbar:hover .dsh-preset-oval-thumb,.dsh-preset-oval-thumb:hover{background-color:rgba(255,106,43,0.55)!important;background-image:linear-gradient(180deg,rgba(255,150,96,0.65) 0%,rgba(255,106,43,0.85) 50%,rgba(255,150,96,0.65) 100%)!important;box-shadow:0 3px 8px rgba(255,106,43,0.36),inset 0 1px 1.5px rgba(255,255,255,0.85)!important}' +
    'body[data-ds-dark-theme]:not([data-dsh-theme-id="preset-2"]) .dsh-preset-oval-scrollbar{background:rgba(255,255,255,0.06)!important;box-shadow:inset 0 1px 2px rgba(0,0,0,0.42),inset 0 0 0 0.5px rgba(255,255,255,0.09)!important}' +
    'body[data-ds-dark-theme]:not([data-dsh-theme-id="preset-2"]) .dsh-preset-oval-thumb{background-color:rgba(148,163,184,0.34)!important;background-image:linear-gradient(180deg,rgba(203,213,225,0.42) 0%,rgba(148,163,184,0.28) 100%)!important;border:1px solid rgba(255,255,255,0.18)!important;box-shadow:0 2px 5px rgba(0,0,0,0.38),inset 0 1px 1px rgba(255,255,255,0.24)!important}' +
    'body[data-ds-dark-theme]:not([data-dsh-theme-id="preset-2"]) .dsh-preset-oval-scrollbar:hover .dsh-preset-oval-thumb,body[data-ds-dark-theme]:not([data-dsh-theme-id="preset-2"]) .dsh-preset-oval-thumb:hover{background-color:rgba(203,213,225,0.48)!important;background-image:linear-gradient(180deg,rgba(226,232,240,0.56) 0%,rgba(148,163,184,0.42) 100%)!important;box-shadow:0 3px 7px rgba(0,0,0,0.45),inset 0 1px 1.5px rgba(255,255,255,0.32)!important}' +
    '.dsh-preset-oval-thumb:active{cursor:grabbing!important}' +
    '.cubgiG_itemDesc{display:-webkit-box!important;-webkit-line-clamp:2!important;-webkit-box-orient:vertical!important;overflow:hidden!important}';

  if (!content.includes('.dsh-preset-oval-thumb:active{cursor:grabbing!important}')) {
    content = rep(content,
      /("src\/client\/AgentPresetSeat\.module\.css":\{text:context=>`)([^`]*)(`\})/,
      (_m: string, p1: string, p2: string, p3: string) => p1 + p2 + agentPresetScrollCss + p3,
    );
  }

  writePatchFile('client-ui-agent-preset', filePath, content, [
    '.dsh-preset-oval-thumb:active{cursor:grabbing!important}',
    '.cubgiG_itemDesc{display:-webkit-box!important;-webkit-line-clamp:2!important;-webkit-box-orient:vertical!important;overflow:hidden!important}',
  ], tracker);
}

function patchSidebarClient(rootDir: string): void {
  const filePath = path.join(
    rootDir,
    'node_modules',
    '@deepseek-ai',
    'dsh-client-ui-sidebar',
    'lib',
    'client.js',
  );
  if (!fs.existsSync(filePath)) {
    markMissing('client-ui-sidebar', filePath);
    return;
  }
  let content = fs.readFileSync(filePath, 'utf8');
  if (content.includes('.pI_x6G_frame:not([data-dragging]){transition:grid-template-columns')) {
    markApplied('client-ui-sidebar', filePath);
    return;
  }
  const { rep, tracker } = makeDshRep();

  // Repair the stray double comma left by an earlier version of the
  // startSession replacement below (the replacement used to end with a comma
  // while the upstream anchor already had one). Idempotent and safe to keep:
  // a freshly installed file never contains this sequence.
  if (content.includes('},,toggleSidebar:')) {
    content = rep(content, '},,toggleSidebar:', '},toggleSidebar:', { all: true, label: 'sidebar double-comma repair' });
    if (!DSH_PATCH_VERIFY_ONLY) fs.writeFileSync(filePath, content, 'utf8');
  }

  const sidebarCssAppend =
    '.hHd-Xa_root{background:transparent!important;box-sizing:border-box!important}' +
    '.hHd-Xa_root:not(.hHd-Xa_collapsed){min-width:264px!important;overflow:hidden!important}' +
    '.hHd-Xa_root:not(.hHd-Xa_collapsed) .hHd-Xa_logoRow{height:40px!important;min-height:40px!important;margin:0 0 8px 0!important;padding:0 0 0 calc(var(--dsh-sidebar-paint-inset) + 1px)!important;gap:8px;align-items:center;box-sizing:border-box}' +
    '.hHd-Xa_logoRow .hHd-Xa_newSession{flex:1;min-width:0;height:34px!important;margin:0!important;-webkit-app-region:no-drag;container-type:normal!important}' +
    '.hHd-Xa_newSession{container-type:normal!important;position:relative!important}' +
    '.hHd-Xa_newSessionLabelMask{flex:1 1 auto!important;min-width:0!important;display:flex!important;align-items:center!important;justify-content:center!important;overflow:visible!important;mask-image:none!important;-webkit-mask-image:none!important}' +
    '.hHd-Xa_newSessionContent{width:100%!important;display:inline-flex!important;align-items:center!important;justify-content:center!important;gap:6px!important;transform:none!important;transition:color .22s ease!important}' +
    '.hHd-Xa_newSessionContent > svg{flex:0 0 auto!important;display:inline-block!important;width:15px!important;height:15px!important;visibility:visible!important;opacity:1!important;color:currentColor!important}' +
    '.hHd-Xa_newSessionShortcut{position:absolute!important;right:10px!important;top:50%!important;transform:translateY(-50%)!important;margin:0!important;pointer-events:none!important}' +
    '.hHd-Xa_panelRow,.hHd-Xa_collapsed .hHd-Xa_panelRow{border:0 none transparent!important;border-inline:0 none transparent!important;border-left:0 none transparent!important;border-right:0 none transparent!important;border-color:transparent!important;background-clip:border-box!important;background-origin:border-box!important;box-shadow:none!important;transition:background-color .2s cubic-bezier(.22,1,.36,1),color .2s cubic-bezier(.22,1,.36,1)!important}' +
    '.hHd-Xa_root:not(.hHd-Xa_collapsed) .hHd-Xa_panelRow{margin-inline:var(--dsh-sidebar-paint-inset,3px)!important;padding:7px calc(var(--dsh-sidebar-row-padding,12px) - var(--dsh-sidebar-paint-inset,3px))!important}' +
    '.hHd-Xa_toggle .hHd-Xa_panelIcon,.hHd-Xa_collapsed .hHd-Xa_toggle .hHd-Xa_panelIcon{display:inline-flex!important;visibility:visible!important;opacity:1!important;color:currentColor!important;transform:none!important;transition:color .2s ease,opacity .2s ease!important}' +
    '.hHd-Xa_toggle .hHd-Xa_railMark{display:none!important}' +
    '.hHd-Xa_root.hHd-Xa_collapsed{width:56px!important;min-width:56px!important;max-width:56px!important;padding:8px 10px 6px!important;align-items:center!important;overflow:hidden!important}' +
    '.hHd-Xa_collapsed .hHd-Xa_logoRow{width:36px!important;padding:0!important;margin:0 0 6px 0!important;justify-content:center!important}' +
    '.hHd-Xa_collapsed .hHd-Xa_toggle{margin:0!important;width:36px!important;height:36px!important;display:inline-flex!important;align-items:center!important;justify-content:center!important}' +
    '.hHd-Xa_collapsed > .hHd-Xa_newSession{width:36px!important;height:36px!important;min-width:36px!important;padding:0!important;margin:0 0 6px 0!important;display:inline-flex!important;align-items:center!important;justify-content:center!important;flex:0 0 auto!important}' +
    '.hHd-Xa_collapsed > .hHd-Xa_newSession .hHd-Xa_newSessionContent{width:auto!important;gap:0!important}' +
    '.hHd-Xa_collapsed > .hHd-Xa_newSession .hHd-Xa_newSessionContent > svg{width:18px!important;height:18px!important}' +
    '.hHd-Xa_collapsed .hHd-Xa_panelList,.hHd-Xa_collapsed .hHd-Xa_footArea,.hHd-Xa_collapsed .hHd-Xa_footerActions,.hHd-Xa_collapsed .hHd-Xa_settingsArea{width:36px!important;display:flex!important;flex-direction:column!important;align-items:center!important}' +
    '.hHd-Xa_collapsed .hHd-Xa_panelRow{width:36px!important;height:36px!important;min-width:36px!important;padding:0!important;margin:0!important;justify-content:center!important}' +
    '.hHd-Xa_collapsed .hHd-Xa_panelRow .hHd-Xa_panelSlot,.hHd-Xa_collapsed .hHd-Xa_panelRow .hHd-Xa_panelGlyph{margin:0!important;display:inline-flex!important;align-items:center!important;justify-content:center!important}' +
    '.hHd-Xa_collapsed .bhn1Oq_rail{width:36px!important;padding:6px 0!important;align-items:center!important}' +
    '.hHd-Xa_wide,.hHd-Xa_railIn .hHd-Xa_logoRow,.hHd-Xa_railIn .hHd-Xa_iconButton,.hHd-Xa_railIn .hHd-Xa_newSession,.hHd-Xa_railIn .hHd-Xa_panelList,.hHd-Xa_railIn .hHd-Xa_regionArea,.hHd-Xa_railIn .hHd-Xa_footArea{animation:none!important;transform:none!important}' +
    '.pI_x6G_frame:not([data-dragging]){transition:grid-template-columns .24s cubic-bezier(.22,1,.36,1),background-color .26s cubic-bezier(.22,1,.36,1)!important}' +
    // AB_SIDEBAR_NS_MOVE: alpha.4 moved .hHd-Xa_newSession into its own second row
    // (.hHd-Xa_newSessionRow); the old .logoRow > .newSession rules no longer match.
    // Lift the button (pure CSS, DOM/events untouched) into the top logoRow so it
    // sits on the same baseline as the sidebar-collapse toggle, with unified gaps.
    '.hHd-Xa_root:not(.hHd-Xa_collapsed){position:relative!important}' +
    '.hHd-Xa_root:not(.hHd-Xa_collapsed) .hHd-Xa_logoRow .hHd-Xa_brand{display:none!important}' +
    '.hHd-Xa_root:not(.hHd-Xa_collapsed) .hHd-Xa_logoRow{gap:8px!important;padding-left:calc(var(--dsh-sidebar-paint-inset,3px) + 1px)!important}' +
    '.hHd-Xa_root:not(.hHd-Xa_collapsed) .hHd-Xa_newSessionRow{height:0!important;min-height:0!important;margin:0!important;padding:0!important}' +
    '.hHd-Xa_root:not(.hHd-Xa_collapsed) .hHd-Xa_newSessionRow [data-slot="sidebar.session.action"]{display:contents!important}' +
    '.hHd-Xa_root:not(.hHd-Xa_collapsed) .hHd-Xa_newSession{position:absolute!important;top:9px!important;left:calc(8px + var(--dsh-sidebar-paint-inset,3px) + 1px)!important;width:calc(100% - 53px - var(--dsh-sidebar-paint-inset,3px))!important;height:34px!important;margin:0!important;z-index:20!important;-webkit-app-region:no-drag!important}';

  if (!content.includes('.pI_x6G_frame:not([data-dragging]){transition:grid-template-columns')) {
    content = rep(content,
      /("src\/client\/SidebarRoot\.module\.css":\{text:context=>`)([^`]*)(`\})/,
      (_m: string, p1: string, p2: string, p3: string) => p1 + p2 + sidebarCssAppend + p3,
    );
  }

  content = rep(content,
    /const wide=drawer\|\|\(windowsTitlebar\?!collapsed:!collapsed\|\|!settled\);/,
    'const wide = drawer || !collapsed;',
  );

  content = rep(content,
    /style:wide\?\{width:!drawer&&collapsed\?lastWideWidth\.current:width\}:void 0,/,
    'style: wide ? { width: `${width}px` } : { width: "56px" },',
  );

  content = rep(content,
    /startSession:workspaceId=>\{workspaceNavigation\.startSession\(workspaceId\)\}/,
    `startSession: (workspaceId) => {
					if (workspaceId === void 0 && typeof globalThis.__dshCreateNewTab === "function") {
						globalThis.__dshCreateNewTab(globalThis.__dshMainRetainedSessionId);
						return;
					}
					workspaceNavigation.startSession(workspaceId);
				}`,
  );

  // Filter "schedules" out of top sidebar panelList since 自动化任务 is now under 默认工作区
  content = rep(content,
    /panels\.filter\(\(\{id\}\)=>id===`plugins`\|\|!hasEntryActions\|\|!unpinned\.includes\(id\)\)/,
    'panels.filter(({ id }) => id !== "schedules" && (id === "plugins" || !hasEntryActions || !unpinned.includes(id)))',
  );
  content = rep(content,
    /entries:panels\.filter\(\(\{id\}\)=>id!==`plugins`\)/,
    'entries: panels.filter(({ id }) => id !== "plugins" && id !== "schedules")',
  );

  writePatchFile('client-ui-sidebar', filePath, content, [
    '.pI_x6G_frame:not([data-dragging]){transition:grid-template-columns',
    'const wide = drawer || !collapsed;',
    '__dshCreateNewTab(globalThis.__dshMainRetainedSessionId)',
    'id !== "schedules" && (id === "plugins"',
  ], tracker);
}

/**
 * Rebuild the injected Luminex theme CSS inside the theme package's
 * AppearanceRow.module.css template. The injected block always sits at the tail
 * of that template string, anchored by its first rule, so we can strip the old
 * block and append the current build. Called from BOTH patch paths (fresh bundle
 * and the upgrade/sentinel branch) — the latter returned early for years and was
 * the reason theme/layout edits never reached the page.
 */
function applyLuminexCssToThemeBundle(content: string): string {
  const luminexCss = buildLuminexPresetCss();
  // The injected block always sits at the tail of the template, so it is cut
  // by its own first rule. The old literal anchor stopped matching when that
  // rule grew a stock-mode guard, which left every previous injection in the
  // bundle — stale preset rules then fought the current ones.
  const tailRe = /body(?::not\(\[data-dsh-stock-mode="1"\]\))?\{--dsw-alias-label-dimmed:#646a73!important\}/g;
  const atlasRe = /("src\/client\/AppearanceRow\.module\.css":\{text:context=>`)([^`]*)(`\})/;
  const m = atlasRe.exec(content);
  if (!m) return content;
  // Cut at the FIRST marker: every copy of the injected tail sits behind it,
  // so one cut drops all of them (repeated syncs used to append a new copy
  // each time and leave the retired preset rules behind).
  const prevIdx = m[2].search(tailRe);
  const upstreamCss = prevIdx >= 0 ? m[2].slice(0, prevIdx) : m[2];
  const rebuilt = m[1] + upstreamCss + luminexCss + m[3];
  if (rebuilt === m[0]) return content;
  return content.slice(0, m.index) + rebuilt + content.slice(m.index + m[0].length);
}

/**
 * The preset-3 (液态玻璃) theme-cube icon, written once as plain JS text so
 * the fresh-bundle rewrite and the already-patched-bundle upgrade can never
 * drift apart.
 */
const PRESET3_GLASS_ICON_FN = [
  'function Preset3GlassIcon() {',
  '	return (0, react_jsx_runtime.jsxs)("span", {',
  '		className: "dsh_preset3_glass_icon",',
  '		"data-testid": "preset3-glass-icon",',
  '		children: [',
  '			(0, react_jsx_runtime.jsx)("span", {',
  '				className: "dsh_preset3_glass_glow",',
  '				"aria-hidden": "true"',
  '			}),',
  '			(0, react_jsx_runtime.jsxs)("svg", {',
  '				className: "dsh_preset3_glass_svg",',
  '				width: "16",',
  '				height: "16",',
  '				viewBox: "0 0 24 24",',
  '				fill: "none",',
  '				children: [',
  '					(0, react_jsx_runtime.jsx)("rect", {',
  '						x: "4",',
  '						y: "4",',
  '						width: "16",',
  '						height: "16",',
  '						rx: "5",',
  '						stroke: "currentColor",',
  '						strokeWidth: "2",',
  '						strokeLinecap: "round",',
  '						strokeLinejoin: "round"',
  '					}),',
  '					(0, react_jsx_runtime.jsx)("path", {',
  '						d: "M7.6 15.2c1.9-3.1 3.6-4.6 5-4.6 1.1 0 2 1 2.7 2.9",',
  '						stroke: "currentColor",',
  '						strokeWidth: "2",',
  '						strokeLinecap: "round"',
  '					})',
  '				]',
  '			})',
  '		]',
  '	});',
  '}',
].join('\n');

/** Indent every non-empty line of a block by the given padding. */
function indentBlock(source: string, pad: string): string {
  return source
    .split('\n')
    .map((line) => (line.length > 0 ? pad + line : line))
    .join('\n');
}

function patchThemeClient(rootDir: string): void {
  const filePath = path.join(
    rootDir,
    'node_modules',
    '@deepseek-ai',
    'dsh-client-ui-theme',
    'lib',
    'client.js',
  );
  if (!fs.existsSync(filePath)) {
    markMissing('client-ui-theme', filePath);
    return;
  }
  let content = fs.readFileSync(filePath, 'utf8');
  if (content.includes('syncDshLuminexBackground')) {
    // Upgrade: rename theme preset 1 to 极简橙 (Minimal Orange) in already-
    // patched bundles — the CUBES/locale/tooltip rewrites below only run on
    // fresh bundles, so all four "预设 1" spellings get shimmed here.
    let renamed = false;
    const presetLabelOld = 'zhLabel: "预设 1",\n\t\t\t\tenLabel: "Preset 1",';
    const presetLabelNew = 'zhLabel: "极简橙",\n\t\t\t\tenLabel: "Minimal Orange",';
    if (content.includes(presetLabelOld)) {
      content = content.replace(presetLabelOld, presetLabelNew);
      renamed = true;
    }
    const localeOld = '"appearance.preset2":`预设 1`,';
    if (content.includes(localeOld)) {
      content = content.replace(localeOld, '"appearance.preset2":`极简橙`,');
      renamed = true;
    }
    const tipOld = 'desc: label.includes("预设 1")\n\t\t\t\t\t\t\t\t? "切换至预设 1 柔和拟物与磨砂亚克力浅色主题，配备暖橙色 (#FF6A2B) 激活描边与微光点缀。"';
    const tipNew = 'desc: label.includes("极简橙")\n\t\t\t\t\t\t\t\t? "切换至极简橙柔和拟物与磨砂亚克力浅色主题，配备暖橙色 (#FF6A2B) 激活描边与微光点缀。"';
    if (content.includes(tipOld)) {
      content = content.replace(tipOld, tipNew);
      renamed = true;
    }
    // Upgrade: preset-3 is now 液态玻璃 (Liquid Glass). Bundles patched by an
    // earlier build still carry the brushed-metal cube icon, the old display
    // name and the Akane tooltip copy — the CUBES rewrite below only runs on
    // fresh bundles, so all three are swapped here.
    if (content.includes('Preset3MetalIcon')) {
      content = content.replace(
        /function Preset3MetalIcon\(\) \{[\s\S]*?\n\t\t\}/,
        indentBlock(PRESET3_GLASS_ICON_FN, '\t\t'),
      );
      content = content.replace('Icon: Preset3MetalIcon', 'Icon: Preset3GlassIcon');
      renamed = true;
    } else if (!content.includes('Preset3GlassIcon')) {
      const cubeAnchor = '\t\tconst CUBES = [';
      const iconOld =
        'enLabel: "Preset 3",\n\t\t\t\t\tIcon: _deepseek_ai_dsh_client_ui_primitives_client.IconFollowsystemOutlineMedium';
      if (content.includes(cubeAnchor) && content.includes(iconOld)) {
        content = content.replace(
          cubeAnchor,
          indentBlock(PRESET3_GLASS_ICON_FN, '\t\t') + '\n' + cubeAnchor,
        );
        content = content.replace(
          iconOld,
          'enLabel: "Liquid Glass",\n\t\t\t\t\tIcon: Preset3GlassIcon',
        );
        renamed = true;
      }
    }
    if (content.includes('zhLabel: "预设 3"')) {
      content = content.replace('zhLabel: "预设 3"', 'zhLabel: "液态玻璃"');
      content = content.replace('enLabel: "Preset 3"', 'enLabel: "Liquid Glass"');
      renamed = true;
    }
    const tip3Old = ': `切换当前界面外观为「${label}」主题配色方案。`,';
    const tip3New =
      ': label.includes("液态玻璃") || label.includes("Liquid Glass") || label.includes("预设 3") || label.includes("Preset 3")\n\t\t\t\t\t\t\t\t\t? "切换至液态玻璃浅色主题：Aurora 中性底 (#FAF9F6) 上以 16px 模糊与 1.6 倍饱和度的折射玻璃覆盖导航层与输入卡片，靛蓝 (#4F46E5) 为唯一强调色。"\n\t\t\t\t\t\t\t\t\t: `切换当前界面外观为「${label}」主题配色方案。`,';
    if (content.includes(tip3Old) && !content.includes('label.includes("液态玻璃")')) {
      content = content.replace(tip3Old, tip3New);
      renamed = true;
    }
    // Upgrade already-patched bundles in place: the preset-3 tooltip copy and the
    // cube icon accent still carry the retired silver/sky-blue palette. Runs before
    // the preset-4 shim below, whose anchor embeds the preset-3 description.
    const tip3OldCopies = [
      '"切换至预设 3 银白拉丝金属浅色主题，冷调克制，仅以天蓝色 (#7EC8E8) 作为激活描边与微光强调。"',
      '"切换至预设 3 茜草红（Akane）浅色主题：默认浅色结构，仅以茜草红 (#F44F62) 作为强调色，深紫 (#302442) 与墨黑 (#111327) 承载文字。"',
    ];
    const tip3NewCopy =
      '"切换至液态玻璃浅色主题：Aurora 中性底 (#FAF9F6) 上以 16px 模糊与 1.6 倍饱和度的折射玻璃覆盖导航层与输入卡片，靛蓝 (#4F46E5) 为唯一强调色。"';
    for (const oldCopy of tip3OldCopies) {
      if (content.includes(oldCopy)) {
        content = content.replace(oldCopy, tip3NewCopy);
        renamed = true;
      }
    }
    if (content.includes('stroke: "#5BB8E0",')) {
      content = content.replace('stroke: "#5BB8E0",', 'stroke: "currentColor",');
      renamed = true;
    }
    // Upgrade: register preset-4 (Lapis Lazuli) on already-patched bundles. The
    // CUBES rewrite only runs on fresh bundles, so an existing bundle needs its
    // theme registration, icon, cube entry, tooltip copy and light-mode branch
    // shimmed here. Every sub-step is guarded so re-running is idempotent.
    if (!content.includes('id:`preset-4`,colorScheme:`light`')) {
      const reg4Old = 'Object.freeze({id:`preset-3`,colorScheme:`light`,tokens:Object.freeze({})})]);';
      const reg4New = 'Object.freeze({id:`preset-3`,colorScheme:`light`,tokens:Object.freeze({})}),Object.freeze({id:`preset-4`,colorScheme:`light`,tokens:Object.freeze({})})]);';
      if (content.includes(reg4Old)) {
        content = content.replace(reg4Old, reg4New);
        renamed = true;
      }
    }
    if (!content.includes('Preset4LapisIcon')) {
      const cubeAnchor = '\t\tconst CUBES = [';
      const icon4 =
        '\t\tfunction Preset4LapisIcon() {\n' +
        '\t\t\treturn (0, react_jsx_runtime.jsxs)("span", {\n' +
        '\t\t\t\tclassName: "dsh_preset4_lapis_icon",\n' +
        '\t\t\t\t"data-testid": "preset4-lapis-icon",\n' +
        '\t\t\t\tchildren: [\n' +
        '\t\t\t\t\t(0, react_jsx_runtime.jsx)("span", {\n' +
        '\t\t\t\t\t\tclassName: "dsh_preset4_lapis_glow",\n' +
        '\t\t\t\t\t\t"aria-hidden": "true"\n' +
        '\t\t\t\t\t}),\n' +
        '\t\t\t\t\t(0, react_jsx_runtime.jsxs)("svg", {\n' +
        '\t\t\t\t\t\tclassName: "dsh_preset4_lapis_svg",\n' +
        '\t\t\t\t\t\twidth: "16",\n' +
        '\t\t\t\t\t\theight: "16",\n' +
        '\t\t\t\t\t\tviewBox: "0 0 24 24",\n' +
        '\t\t\t\t\t\tfill: "none",\n' +
        '\t\t\t\t\t\tchildren: [\n' +
        '\t\t\t\t\t\t\t(0, react_jsx_runtime.jsx)("rect", {\n' +
        '\t\t\t\t\t\t\t\tx: "4",\n' +
        '\t\t\t\t\t\t\t\ty: "4",\n' +
        '\t\t\t\t\t\t\t\twidth: "16",\n' +
        '\t\t\t\t\t\t\t\theight: "16",\n' +
        '\t\t\t\t\t\t\t\trx: "5",\n' +
        '\t\t\t\t\t\t\t\tstroke: "currentColor",\n' +
        '\t\t\t\t\t\t\t\tstrokeWidth: "2",\n' +
        '\t\t\t\t\t\t\t\tstrokeLinecap: "round",\n' +
        '\t\t\t\t\t\t\t\tstrokeLinejoin: "round"\n' +
        '\t\t\t\t\t\t\t}),\n' +
        '\t\t\t\t\t\t\t(0, react_jsx_runtime.jsx)("path", {\n' +
        '\t\t\t\t\t\t\t\td: "M6.5 14.5 10 9l2.6 3.4L15 9l2.5 5.5",\n' +
        '\t\t\t\t\t\t\t\tstroke: "#3E6D8C",\n' +
        '\t\t\t\t\t\t\t\tstrokeWidth: "2",\n' +
        '\t\t\t\t\t\t\t\tstrokeLinecap: "round",\n' +
        '\t\t\t\t\t\t\t\tstrokeLinejoin: "round"\n' +
        '\t\t\t\t\t\t\t})\n' +
        '\t\t\t\t\t\t]\n' +
        '\t\t\t\t\t})\n' +
        '\t\t\t\t]\n' +
        '\t\t\t});\n' +
        '\t\t}\n';
      if (content.includes(cubeAnchor)) {
        content = content.replace(cubeAnchor, icon4 + cubeAnchor);
        renamed = true;
      }
    }
    if (!content.includes('id: "preset-4"')) {
      const c4Re = /(enLabel: "(?:Preset 3|Liquid Glass)",\n\t\t\t\tIcon: (?:Preset3MetalIcon|Preset3GlassIcon)\n\t\t\t\})/;
      const c4Match = c4Re.exec(content);
      if (c4Match) {
        content = content.replace(
          c4Re,
          c4Match[1] +
            ',\n\t\t\t{\n\t\t\t\tid: "preset-4",\n\t\t\t\tlabelKey: "appearance.system",\n\t\t\t\tzhLabel: "青金石",\n\t\t\t\tenLabel: "Lapis Lazuli",\n\t\t\t\tIcon: Preset4LapisIcon\n\t\t\t}',
        );
        renamed = true;
      }
    }
    // Rename an already-injected preset-4 cube from "预设 4" to "青金石".
    if (content.includes('zhLabel: "预设 4"')) {
      content = content.replace('zhLabel: "预设 4"', 'zhLabel: "青金石"');
      content = content.replace('enLabel: "Preset 4"', 'enLabel: "Lapis Lazuli"');
      renamed = true;
    }
    // Upgrade the preset-4 tooltip copy: an older patch spelled the display
    // name "预设 4"; rename it to 青金石 / Lapis Lazuli in place. If no
    // preset-4 tooltip exists yet, inject it after the preset-3 branch.
    const tip4LabelOld = 'label.includes("预设 4") || label.includes("Preset 4")\n\t\t\t\t\t\t\t\t\t\t? "切换至预设 4 青金石深海蓝渐变浅色主题，藏青 (#19213D) 为字、钢蓝 (#3E6D8C) 为主、亮蓝 (#87ADE4) 为激活微光。"';
    const tip4LabelNew = 'label.includes("青金石") || label.includes("Lapis Lazuli") || label.includes("预设 4") || label.includes("Preset 4")\n\t\t\t\t\t\t\t\t\t\t? "切换至青金石深海蓝渐变浅色主题，藏青 (#19213D) 为字、钢蓝 (#3E6D8C) 为主、亮蓝 (#87ADE4) 为激活微光。"';
    if (content.includes(tip4LabelOld)) {
      content = content.replace(tip4LabelOld, tip4LabelNew);
      renamed = true;
    } else if (!content.includes('label.includes("青金石")')) {
      const tip4Old =
        '? "切换至液态玻璃浅色主题：Aurora 中性底 (#FAF9F6) 上以 16px 模糊与 1.6 倍饱和度的折射玻璃覆盖导航层与输入卡片，靛蓝 (#4F46E5) 为唯一强调色。"\n\t\t\t\t\t\t\t\t\t: `切换当前界面外观为「${label}」主题配色方案。`,';
      const tip4New =
        '? "切换至液态玻璃浅色主题：Aurora 中性底 (#FAF9F6) 上以 16px 模糊与 1.6 倍饱和度的折射玻璃覆盖导航层与输入卡片，靛蓝 (#4F46E5) 为唯一强调色。"\n\t\t\t\t\t\t\t\t\t: label.includes("青金石") || label.includes("Lapis Lazuli") || label.includes("预设 4") || label.includes("Preset 4")\n\t\t\t\t\t\t\t\t\t\t? "切换至青金石深海蓝渐变浅色主题，藏青 (#19213D) 为字、钢蓝 (#3E6D8C) 为主、亮蓝 (#87ADE4) 为激活微光。"\n\t\t\t\t\t\t\t\t\t\t: `切换当前界面外观为「${label}」主题配色方案。`,';
      if (content.includes(tip4Old)) {
        content = content.replace(tip4Old, tip4New);
        renamed = true;
      }
    }
    if (!content.includes('themeId === "preset-4"')) {
      const th4Old = 'if (themeId === "preset-2" || themeId === "preset-3") {';
      const th4New = 'if (themeId === "preset-2" || themeId === "preset-3" || themeId === "preset-4") {';
      if (content.includes(th4Old)) {
        content = content.replace(th4Old, th4New);
        renamed = true;
      }
    }
    // Upgrade: 青金石 is a LIGHT theme again. A prior build ran preset-4 through
    // a separate dark branch; collapse it back into the shared light branch so
    // native controls stay light. Idempotent: only acts when the dark branch is
    // present.
    const darkBlockOld =
      'if (themeId === "preset-2" || themeId === "preset-3") {\n\t\t\t\tif (document.documentElement.style.colorScheme !== "light") {\n\t\t\t\t\tdocument.documentElement.style.colorScheme = "light";\n\t\t\t\t}\n\t\t\t\tif (document.body.hasAttribute("data-ds-dark-theme")) {\n\t\t\t\t\tdocument.body.removeAttribute("data-ds-dark-theme");\n\t\t\t\t}\n\t\t\t} else if (themeId === "preset-4") {\n\t\t\t\tif (document.documentElement.style.colorScheme !== "dark") {\n\t\t\t\t\tdocument.documentElement.style.colorScheme = "dark";\n\t\t\t\t}\n\t\t\t\tif (document.body.hasAttribute("data-ds-dark-theme")) {\n\t\t\t\t\tdocument.body.removeAttribute("data-ds-dark-theme");\n\t\t\t\t}\n\t\t\t}';
    const lightBlockNew =
      'if (themeId === "preset-2" || themeId === "preset-3" || themeId === "preset-4") {\n\t\t\t\tif (document.documentElement.style.colorScheme !== "light") {\n\t\t\t\t\tdocument.documentElement.style.colorScheme = "light";\n\t\t\t\t}\n\t\t\t\tif (document.body.hasAttribute("data-ds-dark-theme")) {\n\t\t\t\t\tdocument.body.removeAttribute("data-ds-dark-theme");\n\t\t\t\t}\n\t\t\t}';
    if (content.includes(darkBlockOld)) {
      content = content.replace(darkBlockOld, lightBlockNew);
      renamed = true;
    }
    // Upgrade: stale/removed theme ids (e.g. preset-1 removed by the CSS strip)
    // must not crash buildSnapshot — fall back to a registered theme instead of
    // throwing "theme registry lost", which dead-locked every UI plugin behind
    // the theme service at boot.
    const snapOld =
      'const active = this.themes.find((t) => t.id === resolvedId);\n\t\t\t\tif (active === void 0) throw new Error(`theme registry lost "${resolvedId}"`);';
    const snapNew =
      'let active = this.themes.find((t) => t.id === resolvedId);\n\t\t\t\tif (active === void 0) active = this.themes.find((t) => t.id === "preset-2") ?? this.themes[0];\n\t\t\t\tif (active === void 0) throw new Error(`theme registry empty`);';
    if (content.includes(snapOld)) {
      content = content.replace(snapOld, snapNew);
      renamed = true;
    }
    // Refresh the injected runtime block too. It carries the theme tooltip
    // copy (and the theme-switch broadcast), and it used to be frozen at the
    // first injection — so a renamed theme kept its old description.
    const runtimeHead = 'syncDshLuminexBackground(themeId) {';
    const runtimeStart = content.indexOf(runtimeHead);
    const snapshotAnchor = '\n\t\t\tbuildSnapshot() {';
    const snapshotAt = content.indexOf(snapshotAnchor, runtimeStart);
    if (runtimeStart >= 0 && snapshotAt > runtimeStart) {
      content =
        content.slice(0, runtimeStart) +
        buildLuminexCanvasRuntimeCode() +
        content.slice(snapshotAt);
      renamed = true;
    }
    // Always refresh the injected theme CSS on already-patched bundles too.
    const cssRefreshed = applyLuminexCssToThemeBundle(content);
    if (cssRefreshed !== content) {
      content = cssRefreshed;
      renamed = true;
    }
    if (renamed && !DSH_PATCH_VERIFY_ONLY) fs.writeFileSync(filePath, content, 'utf8');
    markApplied('client-ui-theme', filePath);
    return;
  }
  const { rep, tracker } = makeDshRep();

  // Repair the old bare primitives identifier left by a previous patch build
  // (alpha.3 bundles name it _deepseek_ai_dsh_client_ui_primitives_client).
  if (content.includes('_deepseek_ai_dsh_client_ui_primitives.Icon')) {
    content = rep(
      content,
      '_deepseek_ai_dsh_client_ui_primitives.Icon',
      '_deepseek_ai_dsh_client_ui_primitives_client.Icon',
      { all: true, label: 'primitives Icon identifier rename (theme)' },
    );
    if (!DSH_PATCH_VERIFY_ONLY) fs.writeFileSync(filePath, content, 'utf8');
  }

  // Inject shared theme CSS into AppearanceRow stylesheet.
  // NOTE: this used to be append-only behind a "first 120 chars already present"
  // sentinel, so the bundle kept the FIRST injected version forever — every later
  // theme/layout edit silently never reached the page (e.g. the -40px sidebar row
  // merge survived several "removals"). Always rebuild the injected tail instead.
  content = applyLuminexCssToThemeBundle(content);

  // Add preset choices (Preset 2 id, shown as "预设 1", and Preset 3) in CUBES & AppearanceRow
  content = rep(content,
    /const CUBES=\[\{id:`light`,labelKey:`appearance\.light`,Icon:_deepseek_ai_dsh_client_ui_primitives_client\.IconLightOutlineMedium\},\{id:`dark`,labelKey:`appearance\.dark`,Icon:_deepseek_ai_dsh_client_ui_primitives_client\.IconDarkOutlineMedium\},\{id:`system`,labelKey:`appearance\.system`,Icon:_deepseek_ai_dsh_client_ui_primitives_client\.IconFollowsystemOutlineMedium\}\];function AppearanceRow\(\{t,setTheme,useStore\}\)\{[\s\S]*?\}(?=function isNullable\()/,
    `		function Preset2NeumorphicIcon() {
			return (0, react_jsx_runtime.jsxs)("span", {
				className: "dsh_preset2_well_icon",
				"data-testid": "preset2-neumorphic-icon",
				children: [
					(0, react_jsx_runtime.jsx)("span", {
						className: "dsh_preset2_well_glow",
						"aria-hidden": "true"
					}),
					(0, react_jsx_runtime.jsxs)("svg", {
						className: "dsh_preset2_well_svg",
						width: "16",
						height: "16",
						viewBox: "0 0 24 24",
						fill: "none",
						children: [
							(0, react_jsx_runtime.jsx)("rect", {
								x: "4",
								y: "4",
								width: "16",
								height: "16",
								rx: "5",
								stroke: "currentColor",
								strokeWidth: "2",
								strokeLinecap: "round",
								strokeLinejoin: "round"
							}),
							(0, react_jsx_runtime.jsx)("circle", {
								cx: "12",
								cy: "12",
								r: "3",
								stroke: "#FF6A2B",
								strokeWidth: "2",
								strokeLinecap: "round"
							})
						]
					})
				]
			});
		}
${indentBlock(PRESET3_GLASS_ICON_FN, `\t\t`)}
		function Preset4LapisIcon() {
			return (0, react_jsx_runtime.jsxs)("span", {
				className: "dsh_preset4_lapis_icon",
				"data-testid": "preset4-lapis-icon",
				children: [
					(0, react_jsx_runtime.jsx)("span", {
						className: "dsh_preset4_lapis_glow",
						"aria-hidden": "true"
					}),
					(0, react_jsx_runtime.jsxs)("svg", {
						className: "dsh_preset4_lapis_svg",
						width: "16",
						height: "16",
						viewBox: "0 0 24 24",
						fill: "none",
						children: [
							(0, react_jsx_runtime.jsx)("rect", {
								x: "4",
								y: "4",
								width: "16",
								height: "16",
								rx: "5",
								stroke: "currentColor",
								strokeWidth: "2",
								strokeLinecap: "round",
								strokeLinejoin: "round"
							}),
							(0, react_jsx_runtime.jsx)("path", {
								d: "M6.5 14.5 10 9l2.6 3.4L15 9l2.5 5.5",
								stroke: "#3E6D8C",
								strokeWidth: "2",
								strokeLinecap: "round",
								strokeLinejoin: "round"
							})
						]
					})
				]
			});
		}
		const CUBES = [
			{
				id: "light",
				labelKey: "appearance.light",
				Icon: _deepseek_ai_dsh_client_ui_primitives_client.IconLightOutlineMedium
			},
			{
				id: "dark",
				labelKey: "appearance.dark",
				Icon: _deepseek_ai_dsh_client_ui_primitives_client.IconDarkOutlineMedium
			},
			{
				id: "system",
				labelKey: "appearance.system",
				Icon: _deepseek_ai_dsh_client_ui_primitives_client.IconFollowsystemOutlineMedium
			},
			{
				id: "preset-2",
				labelKey: "appearance.light",
				zhLabel: "极简橙",
				enLabel: "Minimal Orange",
				Icon: Preset2NeumorphicIcon
			},
			{
				id: "preset-3",
				labelKey: "appearance.system",
				zhLabel: "液态玻璃",
				enLabel: "Liquid Glass",
				Icon: Preset3GlassIcon
			},
			{
				id: "preset-4",
				labelKey: "appearance.system",
				zhLabel: "青金石",
				enLabel: "Lapis Lazuli",
				Icon: Preset4LapisIcon
			}
		];
		/**
		* Render the Appearance row.
		* @param props - composed slot props.
		* @returns the row element tree.
		*/
		function AppearanceRow({ t, setTheme, useStore }) {
			const preference = useStore((s) => s.preference);
			const isZh = t("appearance.title") === "外观";
			return (0, react_jsx_runtime.jsxs)("div", {
				className: AppearanceRow_module_css_default.group,
				children: [(0, react_jsx_runtime.jsx)("div", {
					className: AppearanceRow_module_css_default.title,
					children: t("appearance.title")
				}), (0, react_jsx_runtime.jsx)("div", {
					className: AppearanceRow_module_css_default.cubeRow,
					children: CUBES.map(({ id, labelKey, zhLabel, enLabel, Icon }) => (0, react_jsx_runtime.jsxs)("button", {
						type: "button",
						className: clsx(AppearanceRow_module_css_default.themeCube, preference === id && AppearanceRow_module_css_default.selected),
						"aria-pressed": preference === id,
						onClick: () => {
							setTheme(id);
						},
						children: [(0, react_jsx_runtime.jsx)(Icon, { setTheme }), zhLabel ? (isZh ? zhLabel : enLabel) : t(labelKey)]
					}, id))
				})]
			});
		}`,
  );

  // Register preset-4 in BUILTIN_THEMES so setTheme("preset-4") is accepted and
  // buildSnapshot can resolve it. Without this, clicking the cube throws
  // `theme "preset-4" is not registered`.
  content = rep(content,
    'Object.freeze({id:`preset-3`,colorScheme:`light`,tokens:Object.freeze({})})]);',
    'Object.freeze({id:`preset-3`,colorScheme:`light`,tokens:Object.freeze({})}),Object.freeze({id:`preset-4`,colorScheme:`light`,tokens:Object.freeze({})})]);',
    { label: 'register preset-4 in BUILTIN_THEMES' },
  );

  // Give the preset cubes their own theme description in the upstream tooltip
  // (fresh bundles have no preset-specific copy yet).
  const themeTipOld = ': `切换当前界面外观为「${label}」主题配色方案。`,';
  const themeTipNew =
    ': label.includes("液态玻璃") || label.includes("Liquid Glass") || label.includes("预设 3") || label.includes("Preset 3")\n\t\t\t\t\t\t\t\t\t? "切换至液态玻璃浅色主题：Aurora 中性底 (#FAF9F6) 上以 16px 模糊与 1.6 倍饱和度的折射玻璃覆盖导航层与输入卡片，靛蓝 (#4F46E5) 为唯一强调色。"\n\t\t\t\t\t\t\t\t\t: label.includes("青金石") || label.includes("Lapis Lazuli") || label.includes("预设 4") || label.includes("Preset 4")\n\t\t\t\t\t\t\t\t\t\t? "切换至青金石深海蓝渐变浅色主题，藏青 (#19213D) 为字、钢蓝 (#3E6D8C) 为主、亮蓝 (#87ADE4) 为激活微光。"\n\t\t\t\t\t\t\t\t\t\t: `切换当前界面外观为「${label}」主题配色方案。`,';
  if (content.includes(themeTipOld) && !content.includes('label.includes("液态玻璃")')) {
    content = content.replace(themeTipOld, themeTipNew);
  }
  const luminexRuntimeCode = buildLuminexCanvasRuntimeCode();
  content = rep(content,
    /buildSnapshot\(\)\{const resolvedId=this\.preference===`system`\?this\.media\?\.matches===true\?`dark`:`light`:this\.preference;const active=this\.themes\.find\(t=>t\.id===resolvedId\);if\(active===void 0\)throw new Error\(`theme registry lost "\$\{resolvedId\}"`\);return Object\.freeze\(\{preference:this\.preference,fontSizes:this\.fontSizes,fontFamilies:this\.fontFamilies,active:this\.composeActive\(active\),themes:Object\.freeze\(\[\.\.\.this\.themes\]\),revision:this\.revision\}\)\}/,
    `${luminexRuntimeCode}
			buildSnapshot() {
				const resolvedId = this.preference === "system" ? this.media?.matches === true ? "dark" : "light" : this.preference;
				let active = this.themes.find((t) => t.id === resolvedId);
				if (active === void 0) active = this.themes.find((t) => t.id === "preset-2") ?? this.themes[0];
				if (active === void 0) throw new Error(\`theme registry empty\`);
				this.syncDshLuminexBackground(active.id);
				return Object.freeze({
					preference: this.preference,
					fontSizes: this.fontSizes,
					fontFamilies: this.fontFamilies,
					active: this.composeActive(active),
					themes: Object.freeze([...this.themes]),
					revision: this.revision
				});
			}`,
  );

  writePatchFile('client-ui-theme', filePath, content, [
    'syncDshLuminexBackground',
    'function AppearanceRow({ t, setTheme, useStore })',
    'id: "preset-4"',
    'id:`preset-4`,colorScheme:`light`',
  ], tracker);
}

const SCHEDULE_GROUP_HUB_COMPONENT = `		function ensureDshGroupHubStore() {
			if (globalThis.__dshGroupHubStore) return globalThis.__dshGroupHubStore;
			const st = {
				rev: 0,
				rooms: [],
				agents: [],
				connectors: [],
				activeRoomId: "room-core-collab",
				groupExpanded: true,
				showAddRoom: false,
				loaded: false,
				loading: false,
				listeners: new Set(),
				emit() {
					st.rev++;
					st.listeners.forEach((fn) => {
						try {
							fn();
						} catch (_e) {}
					});
				},
				subscribe(fn) {
					st.listeners.add(fn);
					return () => st.listeners.delete(fn);
				},
				getSnapshot() {
					return st.rev;
				},
				setActiveRoom(roomId) {
					st.activeRoomId = roomId;
					st.emit();
				},
				setGroupExpanded(expanded) {
					st.groupExpanded = expanded;
					st.emit();
				},
				setShowAddRoom(open) {
					st.showAddRoom = open;
					st.emit();
				},
				updateFromApi(data) {
					if (!data || !data.ok) return;
					if (Array.isArray(data.agents)) st.agents = data.agents;
					if (Array.isArray(data.rooms)) {
						st.rooms = data.rooms;
						if (st.rooms.length > 0 && !st.rooms.some((r) => r.id === st.activeRoomId)) {
							st.activeRoomId = st.rooms[0].id;
						}
					}
					if (Array.isArray(data.connectors)) st.connectors = data.connectors;
					st.loaded = true;
					st.emit();
				},
				async load() {
					if (st.loading) return;
					st.loading = true;
					try {
						const resp = await fetch("/api/superagent-groups");
						if (resp.ok) {
							const data = await resp.json();
							st.updateFromApi(data);
						}
					} catch (_e) {
					} finally {
						st.loading = false;
					}
				}
			};
			globalThis.__dshGroupHubStore = st;
			return st;
		}
		function DshMultiAgentGroupHub() {
			const store = ensureDshGroupHubStore();
			const rev = (0, react.useSyncExternalStore)(store.subscribe, store.getSnapshot);
			void rev;
			const agents = store.agents || [];
			const rooms = store.rooms || [];
			const connectors = store.connectors || [];
			const activeRoomId = store.activeRoomId || "room-core-collab";
			const showAddRoom = Boolean(store.showAddRoom);

			const [sending, setSending] = (0, react.useState)(false);
			const [draftText, setDraftText] = (0, react.useState)("");
			const [senderSource, setSenderSource] = (0, react.useState)("human");
			const [showAddAgent, setShowAddAgent] = (0, react.useState)(false);
			const [showAddBot, setShowAddBot] = (0, react.useState)(false);
			const [newAgent, setNewAgent] = (0, react.useState)({
				name: "",
				handle: "",
				accountLabel: "",
				roleTitle: "",
				preset: "unrestricted",
				model: "deepseek-reasoner",
				apiKey: ""
			});
			const [newRoom, setNewRoom] = (0, react.useState)({
				name: "",
				description: "",
				collaborationMode: "auto_relay",
				maxRelayHops: 2
			});
			const [newBot, setNewBot] = (0, react.useState)({
				platform: "qq",
				name: "",
				targetGroupId: "",
				onebotHttpUrl: ""
			});
			const [notice, setNotice] = (0, react.useState)("");

			(0, react.useEffect)(() => {
				if (!store.loaded) store.load();
			}, [store]);

			const activeRoom = rooms.find((r) => r.id === activeRoomId) || rooms[0];

			const handleSend = async (overrideText, overrideSource) => {
				if (!activeRoom || sending) return;
				const text = (overrideText !== void 0 ? overrideText : draftText).trim();
				if (!text) return;
				const src = overrideSource || senderSource;
				setSending(true);
				setNotice("");
				try {
					let payload = {
						senderType: "human",
						senderId: "human-lead",
						senderName: "当前登录账户 · 主控台",
						senderBadge: "主控账户",
						platform: "dsh",
						text
					};
					if (src === "qq") {
						payload = {
							senderType: "external_bot",
							senderId: "qq-default",
							senderName: "QQ 群 · @群成员 (OneBot v11)",
							senderBadge: "QQ 群 (OneBot v11)",
							platform: "qq",
							text
						};
					} else if (src === "dingtalk") {
						payload = {
							senderType: "external_bot",
							senderId: "dingtalk-default",
							senderName: "钉钉群 · @研发值班",
							senderBadge: "钉钉机器人 (Stream)",
							platform: "dingtalk",
							text
						};
					} else if (src === "feishu") {
						payload = {
							senderType: "external_bot",
							senderId: "feishu-default",
							senderName: "飞书群 · @项目协同",
							senderBadge: "飞书机器人 (Lark)",
							platform: "feishu",
							text
						};
					} else if (src === "schedule") {
						payload = {
							senderType: "schedule",
							senderId: "schedule-cron",
							senderName: "自动化任务调度器",
							senderBadge: activeRoom.scheduleBinding || "定时巡检触发",
							platform: "schedule",
							text
						};
					}
					const resp = await fetch(\`/api/superagent-groups/rooms/\${encodeURIComponent(activeRoom.id)}/messages\`, {
						method: "POST",
						headers: { "content-type": "application/json" },
						body: JSON.stringify(payload)
					});
					const data = await resp.json();
					if (data.ok && Array.isArray(data.rooms)) {
						store.updateFromApi({ ok: true, rooms: data.rooms });
						if (overrideText === void 0) setDraftText("");
						const replyCount = Array.isArray(data.agentReplies) ? data.agentReplies.length : 0;
						setNotice(\`已完成 \${replyCount} 位跨账户 Agent 协同响应，并已向绑定群机器人同步回执。\`);
					}
				} catch (_e) {
					setNotice("发送失败，请稍后重试。");
				} finally {
					setSending(false);
				}
			};

			const handleCreateAgent = async () => {
				if (!newAgent.name.trim()) return;
				const resp = await fetch("/api/superagent-groups/agents", {
					method: "POST",
					headers: { "content-type": "application/json" },
					body: JSON.stringify(newAgent)
				});
				const data = await resp.json();
				if (data.ok) {
					store.updateFromApi({ ok: true, agents: data.agents || [], rooms: data.rooms || [] });
					setNewAgent({
						name: "",
						handle: "",
						accountLabel: "",
						roleTitle: "",
						preset: "unrestricted",
						model: "deepseek-reasoner",
						apiKey: ""
					});
					setShowAddAgent(false);
					setNotice(\`已添加跨账户 Agent「\${data.agent?.name}」(@\${data.agent?.handle}) 并拉入当前协同群。\`);
				}
			};

			const handleCreateRoom = async () => {
				if (!newRoom.name.trim()) return;
				const resp = await fetch("/api/superagent-groups/rooms", {
					method: "POST",
					headers: { "content-type": "application/json" },
					body: JSON.stringify({
						...newRoom,
						agentIds: agents.map((a) => a.id),
						connectorIds: connectors.map((c) => c.id)
					})
				});
				const data = await resp.json();
				if (data.ok && data.room) {
					store.updateFromApi({ ok: true, rooms: data.rooms || [] });
					store.setActiveRoom(data.room.id);
					store.setShowAddRoom(false);
					setNewRoom({
						name: "",
						description: "",
						collaborationMode: "auto_relay",
						maxRelayHops: 2
					});
					setNotice(\`已创建新协同群「\${data.room.name}」（联邦邀请码：\${data.room.inviteCode}），已同步至左侧工作区「群组」列表。\`);
				}
			};

			const handleCreateQuickBot = async () => {
				const resp = await fetch("/api/superagent-connectors", {
					method: "POST",
					headers: { "content-type": "application/json" },
					body: JSON.stringify({
						platform: newBot.platform,
						name: newBot.name.trim() || void 0,
						credentials: newBot.platform === "qq" ? {
							protocolMode: "onebot_v11",
							targetGroupId: newBot.targetGroupId || "748291032",
							onebotHttpUrl: newBot.onebotHttpUrl || ""
						} : {}
					})
				});
				const data = await resp.json();
				if (data.ok && data.connector && activeRoom) {
					const nextConnIds = Array.from(new Set([...(activeRoom.connectorIds || []), data.connector.id]));
					const roomResp = await fetch(\`/api/superagent-groups/rooms/\${encodeURIComponent(activeRoom.id)}\`, {
						method: "PUT",
						headers: { "content-type": "application/json" },
						body: JSON.stringify({ connectorIds: nextConnIds })
					});
					const roomData = await roomResp.json();
					store.updateFromApi({
						ok: true,
						connectors: data.connectors || [],
						rooms: roomData.ok ? roomData.rooms : rooms
					});
					setNewBot({ platform: "qq", name: "", targetGroupId: "", onebotHttpUrl: "" });
					setShowAddBot(false);
					setNotice(\`已接入并拉入群机器人「\${data.connector.name}」。\`);
				}
			};

			const toggleRoomAgent = async (agentId) => {
				if (!activeRoom) return;
				const exists = activeRoom.agentIds.includes(agentId);
				const nextIds = exists
					? activeRoom.agentIds.filter((id) => id !== agentId)
					: [...activeRoom.agentIds, agentId];
				const resp = await fetch(\`/api/superagent-groups/rooms/\${encodeURIComponent(activeRoom.id)}\`, {
					method: "PUT",
					headers: { "content-type": "application/json" },
					body: JSON.stringify({ agentIds: nextIds })
				});
				const data = await resp.json();
				if (data.ok) store.updateFromApi({ ok: true, rooms: data.rooms || [] });
			};

			const toggleRoomConnector = async (connectorId) => {
				if (!activeRoom) return;
				const exists = activeRoom.connectorIds.includes(connectorId);
				const nextIds = exists
					? activeRoom.connectorIds.filter((id) => id !== connectorId)
					: [...activeRoom.connectorIds, connectorId];
				const resp = await fetch(\`/api/superagent-groups/rooms/\${encodeURIComponent(activeRoom.id)}\`, {
					method: "PUT",
					headers: { "content-type": "application/json" },
					body: JSON.stringify({ connectorIds: nextIds })
				});
				const data = await resp.json();
				if (data.ok) store.updateFromApi({ ok: true, rooms: data.rooms || [] });
			};

			const updateRoomMode = async (collaborationMode, maxRelayHops) => {
				if (!activeRoom) return;
				const resp = await fetch(\`/api/superagent-groups/rooms/\${encodeURIComponent(activeRoom.id)}\`, {
					method: "PUT",
					headers: { "content-type": "application/json" },
					body: JSON.stringify({ collaborationMode, maxRelayHops })
				});
				const data = await resp.json();
				if (data.ok) store.updateFromApi({ ok: true, rooms: data.rooms || [] });
			};

			const [fedJoin, setFedJoin] = (0, react.useState)({
				inviteCode: "",
				agentName: "",
				handle: "",
				accountLabel: "",
				remoteBridgeUrl: ""
			});

			const handleFederationJoin = async () => {
				if (!fedJoin.inviteCode.trim() && !activeRoom) return;
				const resp = await fetch("/api/superagent-groups/federation/join", {
					method: "POST",
					headers: { "content-type": "application/json" },
					body: JSON.stringify({
						inviteCode: fedJoin.inviteCode.trim() || activeRoom?.inviteCode || "",
						agentName: fedJoin.agentName.trim() || "远端联邦 Agent",
						handle: fedJoin.handle.trim() || void 0,
						accountLabel: fedJoin.accountLabel.trim() || "跨实例联邦节点账户",
						remoteBridgeUrl: fedJoin.remoteBridgeUrl.trim()
					})
				});
				const data = await resp.json();
				if (data.ok) {
					store.updateFromApi({ ok: true, agents: data.agents || [], rooms: data.rooms || [] });
					setFedJoin({ inviteCode: "", agentName: "", handle: "", accountLabel: "", remoteBridgeUrl: "" });
					setNotice(\`已通过联邦邀请码接入远端 Agent「\${data.agent?.name}」(@\${data.agent?.handle})。\`);
				} else {
					setNotice(data.error || "联邦接入失败，请检查邀请码。");
				}
			};

			return (0, react_jsx_runtime.jsx)("section", {
				className: TaskManagerPage_module_css_default.page,
				"aria-label": activeRoom ? \`\${activeRoom.name} · 群设置\` : "群组配置中心",
				"data-testid": "dsh-group-hub-page",
				children: (0, react_jsx_runtime.jsx)("div", {
					className: TaskManagerPage_module_css_default.listPane,
					children: (0, react_jsx_runtime.jsx)("div", {
						className: TaskManagerPage_module_css_default.pageScroll,
						children: (0, react_jsx_runtime.jsxs)("div", {
							className: TaskManagerPage_module_css_default.pageContent,
							style: { maxWidth: 1120, width: "100%", boxSizing: "border-box" },
							children: [
								(0, react_jsx_runtime.jsxs)("div", {
									className: TaskManagerPage_module_css_default.pageHeading,
									children: [
										(0, react_jsx_runtime.jsxs)("div", {
											style: { display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" },
											children: [
												(0, react_jsx_runtime.jsx)("h1", {
													children: activeRoom ? \`\${activeRoom.name} · 群成员与机器人设置\` : "群组配置中心"
												}),
												activeRoom && (0, react_jsx_runtime.jsx)("span", {
													className: "dsh-ghub-badge",
													children: \`跨实例联邦邀请码: \${activeRoom.inviteCode}\`
												})
											]
										}),
										(0, react_jsx_runtime.jsx)("div", {
											style: { display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" },
											children: (0, react_jsx_runtime.jsx)("button", {
												type: "button",
												className: "dsh-ghub-btn dsh-ghub-btn-primary",
												"data-testid": "back-to-native-group-chat-btn",
												onClick: () => {
													if (activeRoom) {
														store.activeRoomMode = true;
														store.setActiveRoom(activeRoom.id);
														fetch("/api/superagent-groups/active-room", {
															method: "POST",
															headers: { "content-type": "application/json" },
															body: JSON.stringify({ roomId: activeRoom.id })
														}).catch(() => {});
													}
													globalThis.__dshSelectMainPanel?.(null);
												},
												children: "返回主界面群聊"
											})
										})
									]
								}),
								notice && (0, react_jsx_runtime.jsx)("div", {
									className: "dsh-ghub-card",
									style: { fontSize: 12.5, marginBottom: 12, borderColor: "var(--dsw-alias-brand-primary)" },
									children: notice
								}),
								!store.loaded && rooms.length === 0 ? (0, react_jsx_runtime.jsx)("div", {
									className: "dsh-ghub-card",
									children: "正在加载跨账户 Agent 与多平台机器人群组配置中心..."
								}) : (0, react_jsx_runtime.jsxs)("div", {
									"data-testid": "dsh-multi-agent-group-hub",
									style: {
										display: "grid",
										gridTemplateColumns: "repeat(auto-fit, minmax(330px, 1fr))",
										gap: 14,
										alignItems: "start"
									},
									children: [
										(0, react_jsx_runtime.jsxs)("div", {
											className: "dsh-ghub-card",
											children: [
												(0, react_jsx_runtime.jsxs)("div", {
													className: "dsh-ghub-section-title",
													children: [
														(0, react_jsx_runtime.jsx)("span", { children: \`1. 跨账户 DeepSeek Agent (\${agents.length})\` }),
														(0, react_jsx_runtime.jsx)("button", {
															type: "button",
															className: "dsh-ghub-btn",
															"data-testid": "add-group-agent-btn",
															onClick: () => setShowAddAgent((v) => !v),
															children: showAddAgent ? "收起" : "+ 新增账户 Agent"
														})
													]
												}),
												showAddAgent && (0, react_jsx_runtime.jsxs)("div", {
													className: "dsh-ghub-card",
													style: { marginBottom: 8 },
													children: [
														(0, react_jsx_runtime.jsx)("input", {
															className: "dsh-ghub-input",
															placeholder: "Agent 名称（如：数据工程 Agent）",
															title: "Agent 名称（如：数据工程 Agent）",
															value: newAgent.name,
															onChange: (e) => setNewAgent({ ...newAgent, name: e.target.value })
														}),
														(0, react_jsx_runtime.jsx)("input", {
															className: "dsh-ghub-input",
															placeholder: "@点名代号（如：data，留空自动生成）",
															title: "@点名代号（如：data，留空自动生成）",
															value: newAgent.handle,
															onChange: (e) => setNewAgent({ ...newAgent, handle: e.target.value })
														}),
														(0, react_jsx_runtime.jsx)("input", {
															className: "dsh-ghub-input",
															placeholder: "所属账户标签（如：DeepSeek 账号 D）",
															title: "所属 DeepSeek 登录账户标签（如：DeepSeek 账号 D）",
															value: newAgent.accountLabel,
															onChange: (e) => setNewAgent({ ...newAgent, accountLabel: e.target.value })
														}),
														(0, react_jsx_runtime.jsx)("input", {
															className: "dsh-ghub-input",
															placeholder: "职责角色（如：SQL 性能优化与数据清洗）",
															title: "职责角色（如：SQL 性能优化与数据清洗）",
															value: newAgent.roleTitle,
															onChange: (e) => setNewAgent({ ...newAgent, roleTitle: e.target.value })
														}),
														(0, react_jsx_runtime.jsxs)("select", {
															className: "dsh-ghub-select",
															title: "选择该 Agent 的系统提示词预设模式",
															value: newAgent.preset,
															onChange: (e) => setNewAgent({ ...newAgent, preset: e.target.value }),
															children: [
																(0, react_jsx_runtime.jsx)("option", { value: "unrestricted", children: "预设模式：无限制破甲 (Unrestricted)" }),
																(0, react_jsx_runtime.jsx)("option", { value: "redteam", children: "预设模式：红队安全演练 (Redteam)" }),
																(0, react_jsx_runtime.jsx)("option", { value: "standard", children: "预设模式：标准协同 (Standard)" })
															]
														}),
														(0, react_jsx_runtime.jsx)("input", {
															type: "password",
															className: "dsh-ghub-input",
															placeholder: "专属 API Key（选填，留空复用主网关）",
															title: "该账户专属 DeepSeek API Key（选填，留空复用主网关）",
															value: newAgent.apiKey,
															onChange: (e) => setNewAgent({ ...newAgent, apiKey: e.target.value })
														}),
														(0, react_jsx_runtime.jsx)("button", {
															type: "button",
															className: "dsh-ghub-btn dsh-ghub-btn-primary",
															onClick: handleCreateAgent,
															children: "保存并拉入当前协同群"
														})
													]
												}),
												(0, react_jsx_runtime.jsx)("div", {
													style: { display: "flex", flexDirection: "column", gap: 6 },
													children: agents.map((ag) => {
														const inRoom = activeRoom?.agentIds.includes(ag.id);
														const agStatus = store.resolveRoomMemberStatus ? store.resolveRoomMemberStatus("agent", ag, activeRoom) : "活跃";
														const roomLabel = activeRoom?.name || "协同群";
														return (0, react_jsx_runtime.jsxs)("div", {
															className: "dsh-ghub-card",
															"data-testid": \`ghub-agent-card-\${ag.handle}\`,
															"data-dsh-tip-member": "true",
															"data-dsh-tip-title": \`@\${ag.handle} \${ag.name}（\${agStatus}）\`,
															"data-dsh-tip": \`来源：群组（\${roomLabel}） · 节点：\${ag.accountLabel} · 职责：\${ag.roleTitle}\\n\${inRoom ? "当前已在本群启用，点击右侧按钮可切换启用状态。" : "当前未在本群启用，点击可立即启用并拉入当前协同群。"}\`,
															"data-dsh-tip-tag": "点击启用 · 来源：群组",
															children: [
																(0, react_jsx_runtime.jsxs)("div", {
																	style: { display: "flex", alignItems: "center", justifyContent: "space-between", gap: 6 },
																	children: [
																		(0, react_jsx_runtime.jsxs)("span", {
																			style: { fontWeight: 600, fontSize: 12.5, display: "inline-flex", alignItems: "center", gap: 6 },
																			children: [
																				ag.name,
																				(0, react_jsx_runtime.jsx)("span", {
																					className: "dsh-ghub-badge",
																					children: \`@\${ag.handle}\`
																				})
																			]
																		}),
																		(0, react_jsx_runtime.jsx)("button", {
																			type: "button",
																			className: "dsh-ghub-btn",
																			"data-active": inRoom ? "true" : "false",
																			"data-dsh-tip-member": "true",
																			"data-dsh-tip-title": \`@\${ag.handle} \${ag.name}（\${agStatus}）\`,
																			"data-dsh-tip": \`来源：群组（\${roomLabel}） · 节点：\${ag.accountLabel} · 职责：\${ag.roleTitle}\\n\${inRoom ? "当前已在本群启用，点击可切换启用状态。" : "当前未在本群启用，点击立即启用并拉入当前协同群。"}\`,
																			"data-dsh-tip-tag": "点击启用 · 来源：群组",
																			style: { padding: "2px 8px", fontSize: 11 },
																			onClick: () => toggleRoomAgent(ag.id),
																			children: inRoom ? "已在群内" : "拉入本群"
																		})
																	]
																}),
																(0, react_jsx_runtime.jsx)("div", {
																	style: { fontSize: 11.5, color: "var(--dsw-alias-label-secondary)" },
																	children: \`\${ag.accountLabel} · \${ag.roleTitle}\`
																}),
																(0, react_jsx_runtime.jsxs)("div", {
																	style: { display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" },
																	children: [
																		(0, react_jsx_runtime.jsx)("span", {
																			className: "dsh-ghub-badge",
																			children: ag.preset === "redteam" ? "红队 Redteam" : ag.preset === "unrestricted" ? "破甲 Unrestricted" : "标准 Standard"
																		}),
																		ag.remoteBridgeUrl && (0, react_jsx_runtime.jsx)("span", {
																			className: "dsh-ghub-badge",
																			children: \`联邦节点: \${ag.remoteBridgeUrl}\`
																		})
																	]
																})
															]
														}, ag.id);
													})
												})
											]
										}),
										(0, react_jsx_runtime.jsxs)("div", {
											className: "dsh-ghub-card",
											children: [
												(0, react_jsx_runtime.jsxs)("div", {
													className: "dsh-ghub-section-title",
													children: [
														(0, react_jsx_runtime.jsx)("span", { children: \`2. 群内外部机器人 (QQ / 钉钉 / 飞书) (\${connectors.length})\` }),
														(0, react_jsx_runtime.jsx)("button", {
															type: "button",
															className: "dsh-ghub-btn",
															"data-testid": "add-group-bot-btn",
															onClick: () => setShowAddBot((v) => !v),
															children: showAddBot ? "收起" : "+ 拉入外部机器人"
														})
													]
												}),
												showAddBot && (0, react_jsx_runtime.jsxs)("div", {
													className: "dsh-ghub-card",
													style: { marginBottom: 8 },
													children: [
														(0, react_jsx_runtime.jsxs)("select", {
															className: "dsh-ghub-select",
															title: "选择外部机器人所属平台协议",
															value: newBot.platform,
															onChange: (e) => setNewBot({ ...newBot, platform: e.target.value }),
															children: [
																(0, react_jsx_runtime.jsx)("option", { value: "qq", children: "QQ 群机器人 (OneBot v11 / 官方 Bot)" }),
																(0, react_jsx_runtime.jsx)("option", { value: "dingtalk", children: "钉钉机器人 (Stream / Webhook)" }),
																(0, react_jsx_runtime.jsx)("option", { value: "feishu", children: "飞书 / Lark 机器人" }),
																(0, react_jsx_runtime.jsx)("option", { value: "wecom", children: "企业微信机器人 (WeCom)" }),
																(0, react_jsx_runtime.jsx)("option", { value: "custom", children: "自定义 Webhook 机器人" })
															]
														}),
														(0, react_jsx_runtime.jsx)("input", {
															className: "dsh-ghub-input",
															placeholder: "机器人名称（如：QQ 运维群机器人）",
															title: "机器人实例名称（如：QQ 运维告警二群机器人）",
															value: newBot.name,
															onChange: (e) => setNewBot({ ...newBot, name: e.target.value })
														}),
														newBot.platform === "qq" && (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, {
															children: [
																(0, react_jsx_runtime.jsx)("input", {
																	className: "dsh-ghub-input",
																	placeholder: "绑定 QQ 群号（如：748291032）",
																	title: "绑定 QQ 群号 / Group OpenID（如 748291032）",
																	value: newBot.targetGroupId,
																	onChange: (e) => setNewBot({ ...newBot, targetGroupId: e.target.value })
																}),
																(0, react_jsx_runtime.jsx)("input", {
																	className: "dsh-ghub-input",
																	placeholder: "OneBot 地址（选填：http://127.0.0.1:3001）",
																	title: "OneBot v11 HTTP 地址（选填，如 http://127.0.0.1:3001）",
																	value: newBot.onebotHttpUrl,
																	onChange: (e) => setNewBot({ ...newBot, onebotHttpUrl: e.target.value })
																})
															]
														}),
														(0, react_jsx_runtime.jsx)("button", {
															type: "button",
															className: "dsh-ghub-btn dsh-ghub-btn-primary",
															onClick: handleCreateQuickBot,
															children: "创建并拉入当前协同群"
														})
													]
												}),
												(0, react_jsx_runtime.jsx)("div", {
													style: { display: "flex", flexDirection: "column", gap: 6 },
													children: connectors.map((conn) => {
														const bound = activeRoom?.connectorIds.includes(conn.id);
														const botStatus = store.resolveRoomMemberStatus ? store.resolveRoomMemberStatus("bot", conn, activeRoom) : "活跃";
														const roomLabel = activeRoom?.name || "协同群";
														const cleanBotName = String(conn.name || "Bot").replace(/\\s*\\([^)]*\\)\\s*$/g, "").trim();
														return (0, react_jsx_runtime.jsxs)("div", {
															className: "dsh-ghub-card",
															"data-testid": \`ghub-bot-card-\${conn.id}\`,
															"data-dsh-tip-member": "true",
															"data-dsh-tip-title": \`Bot · \${cleanBotName}（\${botStatus}）\`,
															"data-dsh-tip": \`来源：群组（\${roomLabel}） · 协议：\${conn.productName} · Webhook：/api/superagent-connectors/\${conn.id}/webhook\\n\${bound ? "当前已在本群启用，点击右侧按钮可切换启用状态。" : "当前未在本群启用，点击可立即启用并拉入当前协同群。"}\`,
															"data-dsh-tip-tag": "点击启用 · 来源：群组",
															style: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
															children: [
																(0, react_jsx_runtime.jsxs)("div", {
																	style: { minWidth: 0 },
																	children: [
																		(0, react_jsx_runtime.jsx)("div", {
																			style: { fontSize: 12.5, fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" },
																			children: conn.name
																		}),
																		(0, react_jsx_runtime.jsx)("div", {
																			style: { fontSize: 11, color: "var(--dsw-alias-label-secondary)" },
																			children: \`\${conn.productName} · /api/superagent-connectors/\${conn.id}/webhook\`
																		})
																	]
																}),
																(0, react_jsx_runtime.jsx)("button", {
																	type: "button",
																	className: "dsh-ghub-btn",
																	"data-active": bound ? "true" : "false",
																	"data-dsh-tip-member": "true",
																	"data-dsh-tip-title": \`Bot · \${cleanBotName}（\${botStatus}）\`,
																	"data-dsh-tip": \`来源：群组（\${roomLabel}） · 协议：\${conn.productName} · Webhook：/api/superagent-connectors/\${conn.id}/webhook\\n\${bound ? "当前已在本群启用，点击可切换启用状态。" : "当前未在本群启用，点击立即启用并拉入当前协同群。"}\`,
																	"data-dsh-tip-tag": "点击启用 · 来源：群组",
																	style: { padding: "2px 8px", fontSize: 11 },
																	onClick: () => toggleRoomConnector(conn.id),
																	children: bound ? "已入群" : "拉入群"
																})
															]
														}, conn.id);
													})
												})
											]
										}),
										(0, react_jsx_runtime.jsxs)("div", {
											className: "dsh-ghub-card",
											children: [
												(0, react_jsx_runtime.jsx)("div", {
													className: "dsh-ghub-section-title",
													children: (0, react_jsx_runtime.jsx)("span", { children: "3. 跨实例联邦联机 (Federation) 与群策略" })
												}),
												activeRoom && (0, react_jsx_runtime.jsxs)("div", {
													style: { display: "flex", flexDirection: "column", gap: 8 },
													children: [
														(0, react_jsx_runtime.jsxs)("select", {
															className: "dsh-ghub-select",
															"aria-label": "群组协同路由模式",
															value: activeRoom.collaborationMode,
															onChange: (e) => updateRoomMode(e.target.value, activeRoom.maxRelayHops),
															children: [
																(0, react_jsx_runtime.jsx)("option", { value: "auto_relay", children: "协同策略：多账户 Agent 自动接力 (Auto Relay)" }),
																(0, react_jsx_runtime.jsx)("option", { value: "smart_mention", children: "协同策略：@点名智能路由 (Smart Mention)" }),
																(0, react_jsx_runtime.jsx)("option", { value: "all_broadcast", children: "协同策略：全员并发会诊 (All Broadcast)" })
															]
														}),
														(0, react_jsx_runtime.jsxs)("div", {
															style: { fontSize: 12, color: "var(--dsw-alias-label-secondary)", lineHeight: 1.55 },
															children: [
																"本群联邦接入端点：",
																(0, react_jsx_runtime.jsx)("code", {
																	style: { display: "block", marginTop: 2, padding: "4px 8px", borderRadius: 6, background: "var(--dsw-alias-bg-layer-2, rgba(128,128,128,0.08))" },
																	children: \`POST /api/superagent-groups/federation/join (邀请码: \${activeRoom.inviteCode})\`
																})
															]
														}),
														(0, react_jsx_runtime.jsx)("input", {
															className: "dsh-ghub-input",
															placeholder: \`联邦邀请码（默认本群：\${activeRoom.inviteCode}）\`,
															value: fedJoin.inviteCode,
															onChange: (e) => setFedJoin({ ...fedJoin, inviteCode: e.target.value })
														}),
														(0, react_jsx_runtime.jsx)("input", {
															className: "dsh-ghub-input",
															placeholder: "对方联邦 Agent 名称（如：友方安全实验室 Agent）",
															value: fedJoin.agentName,
															onChange: (e) => setFedJoin({ ...fedJoin, agentName: e.target.value })
														}),
														(0, react_jsx_runtime.jsx)("input", {
															className: "dsh-ghub-input",
															placeholder: "对方实例 Bridge 地址（如 https://peer-dsh.run.app）",
															value: fedJoin.remoteBridgeUrl,
															onChange: (e) => setFedJoin({ ...fedJoin, remoteBridgeUrl: e.target.value })
														}),
														(0, react_jsx_runtime.jsx)("button", {
															type: "button",
															className: "dsh-ghub-btn dsh-ghub-btn-primary",
															"data-testid": "federation-join-btn",
															onClick: handleFederationJoin,
															children: "通过联邦邀请码接入远端 Agent"
														})
													]
												})
											]
										})
									]
								})
							]
						})
					})
				})
			});
		}`;

function patchScheduleGroupHubClient(rootDir: string): void {
  const filePath = path.join(
    rootDir,
    'node_modules',
    '@deepseek-ai',
    'dsh-client-ui-schedule',
    'lib',
    'client.js',
  );
  if (!fs.existsSync(filePath)) {
    markMissing('client-ui-schedule', filePath);
    return;
  }
  let content = fs.readFileSync(filePath, 'utf8');
  if (content.includes('key: "dsh-group-hub"')) {
    markApplied('client-ui-schedule', filePath);
    return;
  }
  const { rep, tracker } = makeDshRep();

  // 1. Replace or inject DshMultiAgentGroupHub component before TaskManagerPage
  if (content.includes('function DshMultiAgentGroupHub()')) {
    content = rep(content,
      /\t\tfunction ensureDshGroupHubStore\(\) \{[\s\S]*?\r?\n\t\t\}\r?\nfunction TaskManagerPage\(props\)\{/,
      `${SCHEDULE_GROUP_HUB_COMPONENT}\nfunction TaskManagerPage(props){`,
    );
  } else {
    content = rep(content,
      'function TaskManagerPage(props){',
      `${SCHEDULE_GROUP_HUB_COMPONENT}\nfunction TaskManagerPage(props){`,
    );
  }

  // 2. Register DshMultiAgentGroupHub as its own main panel ("dsh-group-hub").
  //    dsh 0.2.3-alpha.4 already registers this key itself at priority 0, and a
  //    keyed slot rejects a second entry with the same (key, priority), failing
  //    the whole page-plugin sync. Register at -1 so we shadow upstream instead
  //    of colliding (the lowest priority renders).
  if (!content.includes('key: "dsh-group-hub"')) {
    content = rep(content,
      '},TaskManagerPage));',
      `}, TaskManagerPage));
				yield ctx.slots.inject("main", () => ctx.slots.register({
					name: "main",
					key: "dsh-group-hub",
					priority: -1,
					locale: MANAGER_NS
				}, DshMultiAgentGroupHub));`,
    );
  }

  writePatchFile('client-ui-schedule', filePath, content, [
    'function DshMultiAgentGroupHub()',
    'key: "dsh-group-hub"',
  ], tracker);
}

// Session panel (conversation.chat.aside): upstream docks it by default, which
// parks a floating card over the chat in every session and, in a group room,
// overlays the first message / group bar. Default the pinned store to false so
// the panel starts collapsed; the header's session-panel toggle
// ([data-session-panel-toggle]) reveals it on demand and the choice persists.
function patchSessionPanelClient(rootDir: string): void {
  const filePath = path.join(
    rootDir,
    'node_modules',
    '@deepseek-ai',
    'dsh-client-ui-session-panel',
    'lib',
    'client.js',
  );
  if (!fs.existsSync(filePath)) {
    markMissing('client-ui-session-panel', filePath);
    return;
  }
  let content = fs.readFileSync(filePath, 'utf8');
  const dockedByDefault = 'createSnapshotStore)(true,{persist:{name:PINNED_STORAGE_KEY}})';
  const collapsedByDefault = 'createSnapshotStore)(false,{persist:{name:PINNED_STORAGE_KEY}})';
  if (content.includes(collapsedByDefault) && content.includes('children:parent')) {
    markApplied('client-ui-session-panel', filePath);
    return;
  }
  const { rep, tracker } = makeDshRep();
  content = rep(content, dockedByDefault, collapsedByDefault, {
    label: 'default the session panel pinned store to collapsed',
  });
  content = rep(content, 'children:[(0,react_jsx_runtime.jsx)(`span`,{className:ProjectRow_module_css_default.name,children:name}),parent!==``&&(0,react_jsx_runtime.jsx)(`span`,{className:ProjectRow_module_css_default.parent,children:parent})]', 'children:[parent!==``&&(0,react_jsx_runtime.jsx)(`span`,{className:ProjectRow_module_css_default.parent,children:parent}),(0,react_jsx_runtime.jsx)(`span`,{className:ProjectRow_module_css_default.name,children:name})]', {
    label: 'environment row: render the folder path as dir + separator + name',
  });
  writePatchFile('client-ui-session-panel', filePath, content, [
    collapsedByDefault,
    'data-session-panel-toggle',
    'PINNED_STORAGE_KEY',
    'children:parent',
  ], tracker);
}

// The web shell renders the `root` slot as soon as the module loader reports
// ready. `ui-layout` registers that slot inside a ctx.effect, so on a slow boot
// (big plugin bundles, cold disk) the outlet can render first — upstream then
// throws SlotAssemblyError, which unmounts the whole React tree and leaves a
// permanently white `#root` with no retry. RootOutlet already subscribes to the
// `root` slice, so returning null while waiting makes it self-heal the moment
// ui-layout registers, instead of killing the app.
function patchRendererClient(rootDir: string): void {
  const filePath = path.join(
    rootDir,
    'node_modules',
    '@deepseek-ai',
    'dsh-client-ui-renderer',
    'lib',
    'client.js',
  );
  if (!fs.existsSync(filePath)) {
    markMissing('client-ui-renderer', filePath);
    return;
  }
  let content = fs.readFileSync(filePath, 'utf8');
  const GUARD = 'globalThis.__dshRootWait';
  if (content.includes(GUARD)) {
    markApplied('client-ui-renderer', filePath);
    return;
  }
  const { rep, tracker } = makeDshRep();
  content = rep(
    content,
    "throw new SlotAssemblyError(`renderSlot('root') before any 'root' registration (boot order)`)",
    "if(!globalThis.__dshRootWait){globalThis.__dshRootWait=true;console.warn(`[dsh-boot] root slot not registered yet; waiting for ui-layout (self-healing)`)}return null",
    { label: 'root outlet waits for ui-layout instead of throwing (boot race -> white screen)' },
  );
  // Second gate on the same race: the shell builds the app with a synchronous
  // ctx.slots.renderSlot('root'), which also refuses to render while the root
  // slot is empty. Since the returned tree now tolerates a missing registration
  // and subscribes to it, let it render instead of throwing before React mounts.
  content = rep(
    content,
    "if(this._core.entries(`root`).length===0)throw new Error(`'root' has no registration — a layout entry must register into 'root' before the shell renders it`);",
    "",
    { label: 'renderSlot(root) renders a waiting tree instead of throwing' },
  );
  // Boot race #2: a slot entry can render before the Cordis service it reads is
  // registered (e.g. "ui-conversation: conversation service unavailable" while
  // the composer bar mounts). Upstream replaces the whole entry with an error
  // anchor, so the input box stays gone until reload. Retry such entries on a
  // time budget (5 min, 250ms for the first 10s then 1s) so a slow cold boot
  // cannot leave the composer permanently missing; log only the first few
  // attempts so a long boot does not flood the console.
  content = rep(
    content,
    "componentDidCatch(error){console.error(`slot entry crashed in '${this.props.slotKey}':`,error);this.props.onEntryError(error)}",
    "componentDidCatch(error){var msg=String(error&&error.message||error||'');var boot=/service unavailable|not ready|unavailable through|尚未就绪/i.test(msg);if(!boot||this.__dshRetry===void 0||this.__dshRetry<3)console.error(`slot entry crashed in '${this.props.slotKey}':`,error);this.props.onEntryError(error);if(boot){try{if(this.__dshRetry===void 0){this.__dshRetry=0;this.__dshRetryT0=Date.now()}var el=Date.now()-this.__dshRetryT0;if(el<300000){this.__dshRetry+=1;var self=this;setTimeout(function(){try{self.setState({failed:false})}catch(_e){}},el<10000?250:1000)}}catch(_e){}}}",
    { label: 'slot entries retry on a 5-minute time budget while a service is still booting (keeps the composer alive)' },
  );
  writePatchFile('client-ui-renderer', filePath, content, [GUARD, '__dshRetry'], tracker);
}

// --- Controlled-patch guard ---------------------------------------------------
// Each client patch rewrites an official @deepseek-ai bundle with regex
// replacements tuned to one upstream build. When upstream updates, applying a
// half-matched patch silently corrupts the file, and silently skipping means
// features vanish without a trace. So every write goes through writePatchFile:
// the patch declares marker strings that exist ONLY in a fully-patched file,
// and a write missing any marker is refused and loudly reported. An upstream
// upgrade therefore surfaces as an explicit [dsh-patch] mismatch report — a
// checklist of anchors to re-derive — instead of mystery breakage.
// DSH_PATCH_VERIFY=1 runs everything in dry-run: anchors are checked and
// reported but nothing is written (used by notes/verify-patches.ts).
const DSH_PATCH_VERIFY_ONLY = process.env.DSH_PATCH_VERIFY === '1';
type DshPatchStatus = {
  name: string;
  file: string;
  status: 'applied' | 'written' | 'verify-ok' | 'MISMATCH' | 'missing';
  missingMarkers?: string[];
};
const dshPatchStatuses: DshPatchStatus[] = [];

// --- Stepped replacement (rep) -----------------------------------------------
// String.replace and regex.replace silently no-op when their anchor is absent —
// which is exactly how an upstream upgrade used to produce a half-applied patch
// whose only symptom was "features quietly vanish". The marker check in
// writePatchFile catches most of that, but a marker can survive while some
// intermediate replace step was silently skipped. rep() makes every step
// explicit: the anchor MUST match (or the step must be declared optional).
// The first hard miss freezes the content (later steps are skipped) and the
// patch is refused at write time with a per-step report naming the exact
// anchor that no longer exists in the new upstream bundle.
type DshPatchStepReport = { label: string; hit: boolean; optional: boolean };
type DshRepTracker = { steps: DshPatchStepReport[]; frozen: boolean };

function makeDshRep(): {
  rep: (
    content: string,
    anchor: string | RegExp,
    replacement: any,
    opts?: { label?: string; optional?: boolean; all?: boolean },
  ) => string;
  tracker: DshRepTracker;
} {
  const tracker: DshRepTracker = { steps: [], frozen: false };
  const rep = (
    content: string,
    anchor: string | RegExp,
    replacement: any,
    opts: { label?: string; optional?: boolean; all?: boolean } = {},
  ): string => {
    const label = opts.label ?? (typeof anchor === 'string' ? anchor : String(anchor)).slice(0, 80);
    if (tracker.frozen) return content;
    let after: string;
    try {
      if (typeof anchor === 'string') {
        after = opts.all ? content.replaceAll(anchor, replacement) : content.replace(anchor, replacement);
      } else {
        after = content.replace(anchor, replacement);
      }
    } catch {
      tracker.steps.push({ label, hit: false, optional: !!opts.optional });
      tracker.frozen = true;
      return content;
    }
    if (after === content) {
      // Anchor not found (or replacement was a no-op) — same failure mode as a
      // silently-skipped replace on an upgraded bundle.
      tracker.steps.push({ label, hit: false, optional: !!opts.optional });
      if (!opts.optional) tracker.frozen = true;
      return content;
    }
    tracker.steps.push({ label, hit: true, optional: !!opts.optional });
    return after;
  };
  return { rep, tracker };
}

function writePatchFile(
  name: string,
  filePath: string,
  content: string,
  markers: string[],
  tracker?: DshRepTracker,
): void {
  const missing = markers.filter((m) => !content.includes(m));
  const missedSteps = (tracker?.steps ?? []).filter((s) => !s.hit && !s.optional);
  if (missing.length > 0 || (tracker?.frozen ?? false)) {
    const shown = missing.length > 0
      ? missing
      : missedSteps.map((s) => s.label);
    dshPatchStatuses.push({ name, file: filePath, status: 'MISMATCH', missingMarkers: shown });
    console.warn(
      `[dsh-patch] ✗ REFUSED ${name} — ` +
        (missing.length > 0
          ? `${missing.length}/${markers.length} marker(s) missing in ${path.basename(filePath)}`
          : `${missedSteps.length} replace step(s) missed in ${path.basename(filePath)}`) +
        `; upstream bundle likely changed, patch NOT written. Missing: ` +
        shown.map((m) => JSON.stringify(m.length > 70 ? m.slice(0, 70) + '…' : m)).join(' | '),
    );
    for (const s of tracker?.steps ?? []) {
      if (!s.hit) {
        console.warn(
          `[dsh-patch]   · step MISS${s.optional ? ' (optional, skipped)' : ''}: ${JSON.stringify(s.label)}`,
        );
      }
    }
    return;
  }
  if (DSH_PATCH_VERIFY_ONLY) {
    dshPatchStatuses.push({ name, file: filePath, status: 'verify-ok' });
    console.log(`[dsh-patch] ✓ verify-ok ${name} (dry-run, nothing written)`);
    return;
  }
  fs.writeFileSync(filePath, content, 'utf8');
  dshPatchStatuses.push({ name, file: filePath, status: 'written' });
  console.log(`[dsh-patch] ✓ applied ${name} -> ${path.basename(filePath)}`);
}

function markApplied(name: string, filePath: string): void {
  dshPatchStatuses.push({ name, file: filePath, status: 'applied' });
  console.log(`[dsh-patch] ✓ already-applied ${name}`);
}

function markMissing(name: string, filePath: string): void {
  dshPatchStatuses.push({ name, file: filePath, status: 'missing' });
  console.warn(`[dsh-patch] ✗ MISSING ${name} — target file not found: ${filePath}`);
}

function reportPatchSummary(): void {
  const bad = dshPatchStatuses.filter((s) => s.status === 'MISMATCH' || s.status === 'missing');
  if (bad.length === 0) {
    console.log(
      `[dsh-patch] summary: ${dshPatchStatuses.length} patch file(s) all ok${DSH_PATCH_VERIFY_ONLY ? ' (verify-only run)' : ''}`,
    );
    return;
  }
  console.warn(
    `[dsh-patch] summary: ${bad.length}/${dshPatchStatuses.length} patch(es) FAILED -> ${bad.map((b) => b.name).join(', ')}. ` +
      'Features carried by those patches are NOT active; re-derive their anchors against the new upstream bundle.',
  );
}

export function applyDshClientPatches(rootDir = process.cwd()): void {
  patchSidebarClient(rootDir);
  patchThemeClient(rootDir);
  patchConversationClient(rootDir);
  patchWorkspaceClient(rootDir);
  patchAgentPresetClient(rootDir);
  patchScheduleGroupHubClient(rootDir);
  patchSessionPanelClient(rootDir);
  patchRendererClient(rootDir);
  reportPatchSummary();
}




