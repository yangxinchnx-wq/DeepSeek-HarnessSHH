import fs from 'node:fs';
import path from 'node:path';
import {
  DSH_PATCH_VERIFY_ONLY,
  makeDshRep,
  markApplied,
  markMissing,
  writePatchFile,
} from './infra.ts';
import { FLUSH_SYNC_NEW, FLUSH_SYNC_OLD_RE } from './shared.ts';
import { BROWSER_TASK_TABS_COMPONENT } from './templates.ts';

export function patchConversationClient(rootDir: string): void {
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
					// 2026-12-18（用户反馈「对话丢失」）：关闭最后一个标签不再服务端归档
					// 该会话——真实对话曾被静默归档后从侧栏消失（重启也不回来）。
					// closedIds 是内存态，重启后自动恢复；归档仅由行菜单显式触发。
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
				// 2026-12-18（用户反馈「对话丢失」）：关闭标签不再服务端归档会话，
				// 只做内存态关闭（closedIds，重启即恢复）；归档仅由行菜单显式触发。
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

  // 7. Inject group-mode aware HeroShell (keep above-composer clean when in Group Room mode since Group Identity is pinned at the top below tabs)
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

  // 8. Inject DshGroupRoomNativeBar pinned at the top of the message area (directly below browser tabs)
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
    `children: [renderSlot("conversation.hero.frame", { hero: hero && props.variant !== "embedded" }, { children: (0, react_jsx_runtime.jsxs)("div", { className: ConversationRoot_module_css_default.scrollBody, "data-conversation-scroll": "", children: [sessionId === void 0 ? null : (0, react_jsx_runtime.jsx)(Views, {}), composerSeat] }) }), (0, react_jsx_runtime.jsx)(WidthControls, {`,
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
