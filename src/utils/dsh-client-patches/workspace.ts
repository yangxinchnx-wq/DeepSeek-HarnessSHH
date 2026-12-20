import fs from 'node:fs';
import path from 'node:path';
import {
  makeDshRep,
  markApplied,
  markMissing,
  writePatchFile,
} from './infra.ts';
import { FLUSH_SYNC_NEW, FLUSH_SYNC_OLD_RE } from './shared.ts';

export function patchWorkspaceClient(rootDir: string): void {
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
