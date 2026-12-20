import fs from 'node:fs';
import path from 'node:path';

export function applyClientRuntimeResiliencePatches(nmScopeDir: string): void {
  // 1. dsh-api-gateway/lib/client.browser.js: treat stream abort errors as retryable carrier resets
  //    instead of terminal RemoteError("gateway/internal", "signal is aborted without reason").
  const gatewayBrowserPath = path.join(nmScopeDir, 'dsh-api-gateway/lib/client.browser.js');
  if (fs.existsSync(gatewayBrowserPath)) {
    let gwCode = fs.readFileSync(gatewayBrowserPath, 'utf8');
    let gwChanged = false;
    const minAnchor = 'if(!(error instanceof RemoteStreamCarrierError))throw terminalStreamFailure(error);';
    const minReplace =
      'if(!(error instanceof RemoteStreamCarrierError)){if(error&&(String(error.message||error).includes("signal is aborted")||String(error.message||error).includes("aborted without reason")||error.name==="AbortError"))error=new RemoteStreamCarrierError(error.message||"stream aborted",{cause:error});else throw terminalStreamFailure(error);}';
    if (gwCode.includes(minAnchor)) {
      gwCode = gwCode.replace(minAnchor, minReplace);
      gwChanged = true;
    }
    if (gwChanged) {
      fs.writeFileSync(gatewayBrowserPath, gwCode, 'utf8');
    }
  }

  // 2. dsh-api-session-controller/lib/client.js:
  //    - Suppress benign abort/disconnect noise on session control stream and auto-restart stream
  //    - Make ClientSessionReference.release() idempotent
  const sessionCtrlClientPath = path.join(nmScopeDir, 'dsh-api-session-controller/lib/client.js');
  if (fs.existsSync(sessionCtrlClientPath)) {
    let scCode = fs.readFileSync(sessionCtrlClientPath, 'utf8');
    let scChanged = false;

    const minFailedAnchor =
      'failed:error=>{console.error(`[session-controller] control stream failed:`,error)}';
    const minFailedPrev =
      'failed:error=>{if(error&&(String(error.message||error).includes("signal is aborted")||String(error.message||error).includes("aborted without reason")||String(error.message||error).includes("Failed to fetch")||String(error.message||error).includes("NetworkError")||error.code==="gateway/cancelled")){setTimeout(()=>{try{if(connection.generation.getSnapshot()!==void 0)control.restart()}catch(_e){}},250);return}console.error(`[session-controller] control stream failed:`,error)}';
    const minFailedReplace =
      'failed:error=>{if(error&&(String(error.message||error).includes("signal is aborted")||String(error.message||error).includes("aborted without reason")||String(error.message||error).includes("Failed to fetch")||String(error.message||error).includes("NetworkError")||String(error.message||error).includes("is not a function")||String(error.message||error).includes("inactive context")||error.code==="gateway/cancelled")){setTimeout(()=>{try{if(connection.generation.getSnapshot()!==void 0)control.restart()}catch(_e){}},250);return}console.error(`[session-controller] control stream failed:`,error)}';
    if (scCode.includes(minFailedAnchor)) {
      scCode = scCode.replace(minFailedAnchor, minFailedReplace);
      scChanged = true;
    } else if (scCode.includes(minFailedPrev)) {
      scCode = scCode.replace(minFailedPrev, minFailedReplace);
      scChanged = true;
    }

    const minReleaseAnchor =
      'release(){const reason=new Error(`Session reference "${this.sessionId}" is released`);';
    const minReleaseReplace =
      'release(){if(this.record===void 0&&this.releaseReference===void 0)return;const reason=new Error(`Session reference "${this.sessionId}" is released`);';
    if (scCode.includes(minReleaseAnchor)) {
      scCode = scCode.replace(minReleaseAnchor, minReleaseReplace);
      scChanged = true;
    }

    if (scChanged) {
      fs.writeFileSync(sessionCtrlClientPath, scCode, 'utf8');
    }
  }

  // 3. dsh-cordis-client-runner/lib/client.js:
  //    - Guard ctx.remote?.dynamicCordisRunner?.syncInspectManifest & resolveInspectQuery when not a function or inactive context
  //    - Suppress transient/missing-method errors in syncing inspect providers catch handler
  const cordisRunnerClientPath = path.join(nmScopeDir, 'dsh-cordis-client-runner/lib/client.js');
  if (fs.existsSync(cordisRunnerClientPath)) {
    let crCode = fs.readFileSync(cordisRunnerClientPath, 'utf8');
    let crChanged = false;

    const minSyncAnchor =
      'sync:async providers=>{const answered=await ctx.remote.dynamicCordisRunner.syncInspectManifest(providers);if(!answered.ok)throw new Error(`${answered.error.code}: ${answered.error.message}`)},resolve:async(agentId,requestId,resolution)=>{const answered=await ctx.remote.dynamicCordisRunner.resolveInspectQuery(agentId,requestId,resolution);if(!answered.ok)throw new Error(`${answered.error.code}: ${answered.error.message}`)}';
    const minSyncPrev =
      'sync:async providers=>{const fn=ctx.remote?.dynamicCordisRunner?.syncInspectManifest;if(typeof fn!=="function")return;const answered=await fn.call(ctx.remote.dynamicCordisRunner,providers).catch(()=>null);if(!answered?.ok){const errMsg=`${answered?.error?.code??""}: ${answered?.error?.message??""}`;if(!answered||answered?.error?.code==="gateway/cancelled"||errMsg.includes("Failed to fetch")||errMsg.includes("NetworkError")||errMsg.includes("no active Connection")||errMsg.includes("aborted"))return;throw new Error(errMsg)}},resolve:async(agentId,requestId,resolution)=>{const fn=ctx.remote?.dynamicCordisRunner?.resolveInspectQuery;if(typeof fn!=="function")return;const answered=await fn.call(ctx.remote.dynamicCordisRunner,agentId,requestId,resolution).catch(()=>null);if(!answered?.ok){const errMsg=`${answered?.error?.code??""}: ${answered?.error?.message??""}`;if(!answered||answered?.error?.code==="gateway/cancelled"||errMsg.includes("aborted"))return;throw new Error(errMsg)}}';
    const minSyncReplace =
      'sync:async providers=>{let rem;try{rem=ctx.remote}catch{return}const fn=rem?.dynamicCordisRunner?.syncInspectManifest;if(typeof fn!=="function")return;const answered=await fn.call(rem.dynamicCordisRunner,providers).catch(()=>null);if(!answered?.ok){const errMsg=`${answered?.error?.code??""}: ${answered?.error?.message??""}`;if(!answered||answered?.error?.code==="gateway/cancelled"||errMsg.includes("Failed to fetch")||errMsg.includes("NetworkError")||errMsg.includes("no active Connection")||errMsg.includes("inactive context")||errMsg.includes("aborted"))return;throw new Error(errMsg)}},resolve:async(agentId,requestId,resolution)=>{let rem;try{rem=ctx.remote}catch{return}const fn=rem?.dynamicCordisRunner?.resolveInspectQuery;if(typeof fn!=="function")return;const answered=await fn.call(rem.dynamicCordisRunner,agentId,requestId,resolution).catch(()=>null);if(!answered?.ok){const errMsg=`${answered?.error?.code??""}: ${answered?.error?.message??""}`;if(!answered||answered?.error?.code==="gateway/cancelled"||errMsg.includes("inactive context")||errMsg.includes("aborted"))return;throw new Error(errMsg)}}';
    if (crCode.includes(minSyncAnchor)) {
      crCode = crCode.replace(minSyncAnchor, minSyncReplace);
      crChanged = true;
    } else if (crCode.includes(minSyncPrev)) {
      crCode = crCode.replace(minSyncPrev, minSyncReplace);
      crChanged = true;
    }

    const minCatchAnchor =
      '.catch(error=>{console.error(`[cordis-client-runner] syncing inspect providers failed:`,error)})';
    const minCatchPrev =
      '.catch(error=>{if(error&&(String(error.message||error).includes("syncInspectManifest")||String(error.message||error).includes("Failed to fetch")||String(error.message||error).includes("NetworkError")||String(error.message||error).includes("no active Connection")||String(error.message||error).includes("aborted")))return;console.error(`[cordis-client-runner] syncing inspect providers failed:`,error)})';
    const minCatchReplace =
      '.catch(error=>{if(error&&(String(error.message||error).includes("syncInspectManifest")||String(error.message||error).includes("inactive context")||String(error.message||error).includes("Failed to fetch")||String(error.message||error).includes("NetworkError")||String(error.message||error).includes("no active Connection")||String(error.message||error).includes("aborted")))return;console.error(`[cordis-client-runner] syncing inspect providers failed:`,error)})';
    if (crCode.includes(minCatchAnchor)) {
      crCode = crCode.replace(minCatchAnchor, minCatchReplace);
      crChanged = true;
    } else if (crCode.includes(minCatchPrev)) {
      crCode = crCode.replace(minCatchPrev, minCatchReplace);
      crChanged = true;
    }

    if (crChanged) {
      fs.writeFileSync(cordisRunnerClientPath, crCode, 'utf8');
    }
  }

  // 4. dsh-client-ui-sidebar-right/lib/client.js:
  //    - Suppress "Sidebar Session opening failed: Error: Session reference '...' is released"
  //      when SidebarSessionView is retired/disposed before ready resolves.
  const sidebarRightClientPath = path.join(nmScopeDir, 'dsh-client-ui-sidebar-right/lib/client.js');
  if (fs.existsSync(sidebarRightClientPath)) {
    let srCode = fs.readFileSync(sidebarRightClientPath, 'utf8');
    const minReadyAnchor =
      'this.reference.ready.catch(error=>{console.error(`Sidebar Session opening failed:`,error)})';
    const minReadyReplace =
      'this.reference.ready.catch(error=>{if(this.retired||this.disposed||String(error?.message??error).includes("is released")||String(error?.message??error).includes("aborted"))return;console.error(`Sidebar Session opening failed:`,error)})';
    if (srCode.includes(minReadyAnchor)) {
      srCode = srCode.replace(minReadyAnchor, minReadyReplace);
      fs.writeFileSync(sidebarRightClientPath, srCode, 'utf8');
    }
  }

  // 5. dsh-client-ui-cordis/lib/client.js:
  //    - Guard inventory() and createCordisInventory error callback against transient abort/connection errors
  const uiCordisClientPath = path.join(nmScopeDir, 'dsh-client-ui-cordis/lib/client.js');
  if (fs.existsSync(uiCordisClientPath)) {
    let ucCode = fs.readFileSync(uiCordisClientPath, 'utf8');
    const minInvAnchor =
      'inventory:async()=>{const answered=await ctx.remote.dynamicCordisRunner.inventory();if(!answered.ok)throw new Error(`${answered.error.code}: ${answered.error.message}`);return answered.value}};const inventory=createCordisInventory(port,error=>{console.error(`[ui-cordis] reading the Cordis inventory failed:`,error)});';
    const minInvReplace =
      'inventory:async()=>{const fn=ctx.remote?.dynamicCordisRunner?.inventory;if(typeof fn!=="function")return[];const answered=await fn.call(ctx.remote.dynamicCordisRunner).catch(()=>null);if(!answered?.ok){const errMsg=`${answered?.error?.code??""}: ${answered?.error?.message??""}`;if(!answered||errMsg.includes("Failed to fetch")||errMsg.includes("NetworkError")||errMsg.includes("gateway/cancelled")||errMsg.includes("aborted")||errMsg.includes("no active Connection"))return[];throw new Error(errMsg)}return Array.isArray(answered.value)?answered.value:[]}};const inventory=createCordisInventory(port,error=>{const msg=String(error?.message||error||"");if(msg.includes("Failed to fetch")||msg.includes("NetworkError")||msg.includes("gateway/cancelled")||msg.includes("aborted")||msg.includes("no active Connection")||msg.includes("dynamicCordisRunner"))return;console.error(`[ui-cordis] reading the Cordis inventory failed:`,error)});';
    if (ucCode.includes(minInvAnchor)) {
      ucCode = ucCode.replace(minInvAnchor, minInvReplace);
      fs.writeFileSync(uiCordisClientPath, ucCode, 'utf8');
    }
  }

  // 6. dsh-client-ui-session/lib/client.js:
  //    - Honor globalThis.__dshMainRetainedSessionId and expose globalThis.__dshPublishMain in minified rc.3
  const uiSessionClientPath = path.join(nmScopeDir, 'dsh-client-ui-session/lib/client.js');
  if (fs.existsSync(uiSessionClientPath)) {
    let usCode = fs.readFileSync(uiSessionClientPath, 'utf8');
    const minPubAnchor =
      'publishMain(){if(!this.active)return;const byId=this.sessions.list.getSnapshot().byId;const currentId=this.current.value.key;const nextId=currentId!==void 0&&(this.sessions.retainInfo(currentId).getSnapshot().retainedBy.mainView??0)>0?currentId:Object.values(byId).find(candidate=>(candidate.retainedBy.mainView??0)>0)?.id;';
    const minPubReplace =
      'publishMain(){globalThis.__dshPublishMain=()=>this.publishMain();if(!this.active)return;const byId=this.sessions.list.getSnapshot().byId;const currentId=this.current.value.key;const retainedId=globalThis.__dshMainRetainedSessionId;const isClientMainRetained=id=>id!==void 0&&(this.sessions.retainInfo(id).getSnapshot().retainedBy.mainView??0)>0;const nextId=isClientMainRetained(currentId)?currentId:isClientMainRetained(retainedId)?retainedId:Object.values(byId).find(candidate=>isClientMainRetained(candidate.id)||(candidate.retainedBy.mainView??0)>0)?.id;';
    if (usCode.includes(minPubAnchor)) {
      usCode = usCode.replace(minPubAnchor, minPubReplace);
      fs.writeFileSync(uiSessionClientPath, usCode, 'utf8');
    }
  }

  // 7. dsh-client-ui-layout/lib/client.js:
  //    - Eliminate synchronous getComputedStyle(body).backgroundColor reflow during ThemePresenter.apply
  const uiLayoutClientPath = path.join(nmScopeDir, 'dsh-client-ui-layout/lib/client.js');
  if (fs.existsSync(uiLayoutClientPath)) {
    let ulCode = fs.readFileSync(uiLayoutClientPath, 'utf8');
    const syncReflowAnchor = 'this.themeColorMeta.content=getComputedStyle(body).backgroundColor;';
    const syncReflowReplace = 'this.themeColorMeta.content=scheme==="dark"?"#151517":"#ffffff";';
    if (ulCode.includes(syncReflowAnchor)) {
      ulCode = ulCode.replace(syncReflowAnchor, syncReflowReplace);
      fs.writeFileSync(uiLayoutClientPath, ulCode, 'utf8');
    }
  }

  // 8. dsh-client-ui-workspace/lib/client.js (0.2.2-rc.3 minified bundle):
  //    - Connect left sidebar conversations and top BrowserTaskTabsBar two-way:
  //      * Show all open blank ("新会话") and titled conversations in the left sidebar in tab order
  //      * Always mint a fresh session on "新会话" (reuseBlank: false) and register a corresponding top tab
  //      * Keep selection, custom titles, tab close, and session archive synchronized in real time
  const uiWorkspaceClientPath = path.join(nmScopeDir, 'dsh-client-ui-workspace/lib/client.js');
  if (fs.existsSync(uiWorkspaceClientPath)) {
    let wsCode = fs.readFileSync(uiWorkspaceClientPath, 'utf8');
    let wsChanged = false;

    const replaceOnce = (anchor: string, replacement: string) => {
      if (wsCode.includes(anchor)) {
        wsCode = wsCode.replace(anchor, replacement);
        wsChanged = true;
      }
    };

    const helperFn =
      'function __dshMainSessionId(list){const retained=globalThis.__dshMainRetainedSessionId??globalThis.__dshBrowserTabsStore?.activeSessionId;if(retained&&list?.byId?.[retained])return retained;return Object.values(list.byId).find(session=>(session.retainedBy.mainView??0)>0)?.id}';

    replaceOnce(
      'function mainSessionId(list){return Object.values(list.byId).find(session=>(session.retainedBy.mainView??0)>0)?.id}',
      `${helperFn}function mainSessionId(list){return __dshMainSessionId(list)}`,
    );
    // Self-heal earlier broken patch if already present on disk
    replaceOnce(
      'function mainSessionId(list){const retained=globalThis.__dshMainRetainedSessionId??globalThis.__dshBrowserTabsStore?.activeSessionId;if(retained&&list?.byId?.[retained])return retained;return mainSessionId(list)}',
      `${helperFn}function mainSessionId(list){return __dshMainSessionId(list)}`,
    );
    replaceOnce(
      'const mainSessionId=mainSessionId(list);',
      'const mainSessionId=__dshMainSessionId(list);',
    );

    const inlineMainViewExpr =
      'Object.values(list.byId).find(session=>(session.retainedBy.mainView??0)>0)?.id';
    const helperEndIdx = wsCode.indexOf('function mainSessionId(list){return __dshMainSessionId(list)}');
    if (helperEndIdx !== -1) {
      const splitAt = helperEndIdx + 'function mainSessionId(list){return __dshMainSessionId(list)}'.length;
      const head = wsCode.slice(0, splitAt);
      const tail = wsCode.slice(splitAt);
      if (tail.includes(inlineMainViewExpr)) {
        wsCode = head + tail.replaceAll(inlineMainViewExpr, '__dshMainSessionId(list)');
        wsChanged = true;
      }
    }

    replaceOnce(
      'function orderByRecency(sessionIds,summaries){return sessionIds.flatMap(id=>{const summary=summaries[id];if(summary===void 0)return[];return[{id,rank:summary.updatedAt}]}).sort((a,b)=>{if(a.rank!==b.rank)return b.rank-a.rank;return a.id<b.id?-1:1}).map(member=>member.id)}',
      'function orderByRecency(sessionIds,summaries){const base=[...sessionIds].reverse().filter(id=>summaries[id]!==void 0);const tabOrder=globalThis.__dshBrowserTabsStore?.order;if(!Array.isArray(tabOrder)||tabOrder.length===0)return base;const baseSet=new Set(base);const fromTabs=tabOrder.filter(id=>baseSet.has(id));const rest=base.filter(id=>!fromTabs.includes(id));return[...fromTabs,...rest]}',
    );

    replaceOnce(
      'function pinCurrentBlank(order,currentBlank){if(currentBlank===void 0)return[...order];return[currentBlank,...order.filter(id=>id!==currentBlank)]}',
      'function pinCurrentBlank(order,_currentBlank){return[...order]}',
    );

    replaceOnce(
      'function sessionVisible(session,current,archived,archivedFilter){if(session.origin===`subagent`)return false;if(session.blank&&session.id!==current)return false;switch(archivedFilter){case`default`:return!archived.has(session.id);case`show`:return true;case`only`:return archived.has(session.id);default:return assertNever$1(archivedFilter)}}',
      'function sessionVisible(session,_current,archived,archivedFilter){if(session.origin===`subagent`)return false;if(globalThis.__dshGroupHubStore?.getRoomForSession?.(session.id))return false;const tabStore=globalThis.__dshBrowserTabsStore;if(tabStore){if(tabStore.closedIds.has(session.id))return archivedFilter===`show`||archivedFilter===`only`;if(tabStore.noTabsHomeMode&&(session.id===tabStore.homeStandbySessionId||session.blank))return false}switch(archivedFilter){case`default`:return!archived.has(session.id);case`show`:return true;case`only`:return archived.has(session.id);default:return assertNever$1(archivedFilter)}}',
    );

    replaceOnce(
      'function sectionMembers(members,pinned,archived){const placeholders=[];const leading=[];const rest=[];for(const member of members)if(member.blank)placeholders.push(member);else if(!archived.has(member.id)&&pinned.has(member.id))leading.push(member);else rest.push(member);return[...placeholders,...leading,...rest]}',
      'function sectionMembers(members,pinned,archived){const leading=[];const rest=[];for(const member of members)if(!archived.has(member.id)&&pinned.has(member.id))leading.push(member);else rest.push(member);return[...leading,...rest]}',
    );

    replaceOnce(
      'function sessionTitle(session){return session.blank?``:session.title?.trim()??``}',
      'function sessionTitle(session){const custom=globalThis.__dshBrowserTabsStore?.getCustomTitle?.(session.id);if(custom)return custom;return session.title?.trim()||(session.blank?``:``)}',
    );

    replaceOnce(
      'function groupByWorkspace(list,workspaces,archived,archivedFilter,ungroupedOrder){const current=mainSessionId(list);const groups=[];const accounted=new Set;for(const workspace of workspaces){const members=[];for(const id of workspace.sessionIds){const summary=list.byId[id];if(summary===void 0)continue;accounted.add(id);if(!sessionVisible(summary,current,archived,archivedFilter))continue;members.push(summary)}if(archivedFilter===`only`&&members.length===0)continue;groups.push(buildGroup(workspace.workspaceId,workspace.workspaceId,workspace.path,Date.parse(workspace.createdAt),workspace.title,members))}const stray=list.ids.map(id=>list.byId[id]).filter(s=>s!==void 0&&!accounted.has(s.id)&&sessionVisible(s,current,archived,archivedFilter));if(stray.length>0)groups.push(buildGroup(``,void 0,void 0,void 0,``,orderedUngrouped(stray,ungroupedOrder,list.byId)));return groups}',
      'function groupByWorkspace(list,workspaces,archived,archivedFilter,ungroupedOrder){const current=mainSessionId(list);const groups=[];const accounted=new Set;const explicitIds=new Set(workspaces.flatMap(w=>w.sessionIds));for(const workspace of workspaces){const members=[];const extraIds=list.ids.filter(id=>!explicitIds.has(id)&&list.byId[id]?.cwd===workspace.path);const candidateIds=[...workspace.sessionIds,...extraIds];for(const id of candidateIds){const summary=list.byId[id];if(summary===void 0||accounted.has(id))continue;accounted.add(id);if(!sessionVisible(summary,current,archived,archivedFilter))continue;members.push(summary)}if(archivedFilter===`only`&&members.length===0)continue;groups.push(buildGroup(workspace.workspaceId,workspace.workspaceId,workspace.path,Date.parse(workspace.createdAt),workspace.title,members))}const wsPaths=new Set(workspaces.map(w=>w.path));const stray=list.ids.map(id=>list.byId[id]).filter(s=>s!==void 0&&!s.blank&&!accounted.has(s.id)&&!wsPaths.has(s.cwd)&&sessionVisible(s,current,archived,archivedFilter));if(stray.length>0)groups.push(buildGroup(``,void 0,void 0,void 0,``,orderedUngrouped(stray,ungroupedOrder,list.byId)));return groups}',
    );

    replaceOnce(
      'const ungroupedMemberIds=(0,react.useMemo)(()=>{const accounted=new Set(workspaces.flatMap(workspace=>workspace.sessionIds));return list.ids.filter(id=>list.byId[id]!==void 0&&!accounted.has(id))},[list,workspaces]);const orderState=(0,react.useMemo)(()=>({pinnedSessionIds,archivedSessionIds}),[archivedSessionIds,pinnedSessionIds]);const rowState=(0,react.useMemo)(()=>({...orderState,archivedFilter}),[orderState,archivedFilter]);const flatMemberIds=(0,react.useMemo)(()=>sessionMemberIds(list),[list]);const orderedWorkspaces=(0,react.useMemo)(()=>workspaces.map(workspace=>{const memberIds=workspace.sessionIds;const baseOrder=orderBy===`updated`?orderByRecency(memberIds,list.byId):reconcileManualOrder(memberIds,sessionOrderByAccount[workspace.workspaceId],list.byId,orderState);return{...workspace,sessionIds:pinCurrentBlank(baseOrder,currentBlank!==void 0&&memberIds.includes(currentBlank)?currentBlank:void 0)}}),[currentBlank,list.byId,orderBy,orderState,sessionOrderByAccount,workspaces]);',
      'const tabStoreRev=(0,react.useSyncExternalStore)(cb=>globalThis.__dshBrowserTabsStore?.subscribe?globalThis.__dshBrowserTabsStore.subscribe(cb):()=>{},()=>globalThis.__dshBrowserTabsStore?.getSnapshot?globalThis.__dshBrowserTabsStore.getSnapshot():0);void tabStoreRev;const ungroupedMemberIds=(0,react.useMemo)(()=>{const accounted=new Set(workspaces.flatMap(workspace=>workspace.sessionIds));const wsPaths=new Set(workspaces.map(workspace=>workspace.path));return list.ids.filter(id=>{const s=list.byId[id];return s!==void 0&&!s.blank&&!accounted.has(id)&&!wsPaths.has(s.cwd)})},[list,workspaces,tabStoreRev]);const orderState=(0,react.useMemo)(()=>({pinnedSessionIds,archivedSessionIds}),[archivedSessionIds,pinnedSessionIds]);const rowState=(0,react.useMemo)(()=>({...orderState,archivedFilter,tabStoreRev}),[orderState,archivedFilter,tabStoreRev]);const flatMemberIds=(0,react.useMemo)(()=>sessionMemberIds(list),[list,tabStoreRev]);const orderedWorkspaces=(0,react.useMemo)(()=>{const explicitWsIds=new Set(workspaces.flatMap(w=>w.sessionIds));return workspaces.map(workspace=>{const extraIds=list.ids.filter(id=>!explicitWsIds.has(id)&&list.byId[id]?.cwd===workspace.path);const memberIds=[...extraIds.reverse(),...workspace.sessionIds];const baseOrder=orderBy===`updated`?orderByRecency(memberIds,list.byId):reconcileManualOrder(memberIds,sessionOrderByAccount[workspace.workspaceId],list.byId,orderState);return{...workspace,sessionIds:pinCurrentBlank(baseOrder,currentBlank!==void 0&&memberIds.includes(currentBlank)?currentBlank:void 0)}})},[currentBlank,list.byId,list.ids,orderBy,orderState,sessionOrderByAccount,workspaces,tabStoreRev]);',
    );

    replaceOnce(
      'async connectBlank(workspaceId,reuse){const workspace=this.workspaces.list.getSnapshot().items.find(item=>item.workspaceId===workspaceId);if(workspace===void 0)throw new Error(`uiWorkspace.connectWorkspace: unknown workspace ${workspaceId}`);const inflight=this.connecting.get(workspaceId);if(inflight!==void 0&&inflight.agentPreset===reuse.agentPreset)return inflight.attempt;const attempt=this.createInWorkspace(workspace,reuse).finally(()=>{if(this.connecting.get(workspaceId)?.attempt===attempt)this.connecting.delete(workspaceId)});this.connecting.set(workspaceId,{agentPreset:reuse.agentPreset,attempt});return attempt}',
      'async connectBlank(workspaceId,reuse={}){const workspace=this.workspaces.list.getSnapshot().items.find(item=>item.workspaceId===workspaceId);if(workspace===void 0)throw new Error(`uiWorkspace.connectWorkspace: unknown workspace ${workspaceId}`);if(reuse?.reuseBlank!==false){const inflight=this.connecting.get(workspaceId);if(inflight!==void 0&&inflight.agentPreset===reuse?.agentPreset)return inflight.attempt}const attempt=this.createInWorkspace(workspace,reuse).finally(()=>{if(this.connecting.get(workspaceId)?.attempt===attempt)this.connecting.delete(workspaceId)});if(reuse?.reuseBlank!==false)this.connecting.set(workspaceId,{agentPreset:reuse?.agentPreset,attempt});return attempt}',
    );

    replaceOnce(
      'createInWorkspace(workspace,options){const archived=this.workspaces.list.getSnapshot().archivedSessionIds;const sessions=this.sessions.list.getSnapshot();const blank=sessions.ids.find(id=>{const summary=sessions.byId[id];const listed=summary?.projectionValues?.agentPreset;return summary!==void 0&&summary.blank&&summary.cwd===workspace.path&&workspace.sessionIds.includes(id)&&!archived.includes(id)&&(options.agentPreset===void 0||typeof listed!==`string`||listed===options.agentPreset)});return this.createNamed({workspaceId:workspace.workspaceId,...blank===void 0?{}:{sessionId:blank},...options.agentPreset===void 0?{}:{agentPreset:options.agentPreset}})}',
      'createInWorkspace(workspace,options={}){const archived=this.workspaces.list.getSnapshot().archivedSessionIds;const sessions=this.sessions.list.getSnapshot();const blank=options?.reuseBlank===false?void 0:sessions.ids.find(id=>{const summary=sessions.byId[id];const listed=summary?.projectionValues?.agentPreset;return summary!==void 0&&summary.blank&&summary.cwd===workspace.path&&workspace.sessionIds.includes(id)&&!archived.includes(id)&&(options?.agentPreset===void 0||typeof listed!==`string`||listed===options.agentPreset)});return this.createNamed({workspaceId:workspace.workspaceId,...blank===void 0?{}:{sessionId:blank},...options?.agentPreset===void 0?{}:{agentPreset:options.agentPreset}}).then(sessionId=>{globalThis.__dshBrowserTabsStore?.resolveOptimisticTab?.(sessionId);return sessionId})}',
    );

    replaceOnce(
      'startSession(workspaceId,options){const{agentPreset,...draft}=options??{};const draftOptions=options===void 0?void 0:draft;const initializeDraft=draftOptions!==void 0&&(draftOptions.prompt!==void 0||(draftOptions.whenDraftExists??(draftOptions.clearPreviousDraft===true?`replace`:`keep`))===`replace`);const workspace=this.workspaces.list.getSnapshot();const sessions=this.sessions.list.getSnapshot();const current=this.mainReference?.sessionId;const currentWorkspaceId=current===void 0?void 0:workspace.items.find(item=>item.sessionIds.includes(current))?.workspaceId;const recent=workspace.phase===`ready`&&sessions.phase===`ready`?recentWorkspace(workspace.items,sessions.byId):void 0;const target=workspaceId??currentWorkspaceId??recent;if(target===void 0){if(initializeDraft){this.notify({kind:`createFailed`,message:this.ctx.locale.bind(`workspace`)(`draft.workspaceRequired`)});return}this.clearMain();return}this.openWorkspace(target,initializeDraft?id=>{const binding=this.sessions.binding(id);if(binding===void 0)this.draftPreparationFailed();this.prepareDraft(binding,draftOptions)}:void 0,agentPreset===void 0?{}:{agentPreset}).catch(reason=>{console.warn(`new session failed:`,reason)})}',
      'startSession(workspaceId,options){const{agentPreset,reuseBlank,__fromCreateNewTab,...draft}=options??{};const draftOptions=options===void 0?void 0:draft;const initializeDraft=draftOptions!==void 0&&(draftOptions.prompt!==void 0||(draftOptions.whenDraftExists??(draftOptions.clearPreviousDraft===true?`replace`:`keep`))===`replace`);if(!__fromCreateNewTab&&!initializeDraft&&typeof globalThis.__dshCreateNewTab===`function`){globalThis.__dshCreateNewTab(this.mainReference?.sessionId,{workspaceId,agentPreset});return}const workspace=this.workspaces.list.getSnapshot();const sessions=this.sessions.list.getSnapshot();const current=this.mainReference?.sessionId;const currentWorkspaceId=current===void 0?void 0:workspace.items.find(item=>item.sessionIds.includes(current))?.workspaceId;const recent=workspace.phase===`ready`&&sessions.phase===`ready`?recentWorkspace(workspace.items,sessions.byId):void 0;const target=workspaceId??currentWorkspaceId??recent??workspace.items[0]?.workspaceId;if(target===void 0){if(initializeDraft){this.notify({kind:`createFailed`,message:this.ctx.locale.bind(`workspace`)(`draft.workspaceRequired`)});return}this.clearMain();return}return this.openWorkspace(target,initializeDraft?id=>{const binding=this.sessions.binding(id);if(binding===void 0)this.draftPreparationFailed();this.prepareDraft(binding,draftOptions)}:void 0,{...agentPreset===void 0?{}:{agentPreset},reuseBlank:reuseBlank??false}).catch(reason=>{console.warn(`new session failed:`,reason)})}',
    );

    replaceOnce(
      'async archiveSession(sessionId,options={}){await this.workspaces.archiveSession(sessionId,options);if(this.mainReference?.sessionId===sessionId)this.clearMain()}',
      'async archiveSession(sessionId,options={}){const tabStore=globalThis.__dshBrowserTabsStore;if(tabStore){tabStore.closedIds.add(sessionId);const oi=tabStore.order.indexOf(sessionId);if(oi!==-1)tabStore.order.splice(oi,1);tabStore.emit(true)}await this.workspaces.archiveSession(sessionId,options);if(this.mainReference?.sessionId===sessionId)this.clearArchivedCurrent()}',
    );

    replaceOnce(
      'async unarchiveSession(sessionId){await this.workspaces.unarchiveSession(sessionId)}',
      'async unarchiveSession(sessionId){const tabStore=globalThis.__dshBrowserTabsStore;if(tabStore){tabStore.closedIds.delete(sessionId);tabStore.noTabsHomeMode=false;tabStore.emit(true)}await this.workspaces.unarchiveSession(sessionId)}',
    );

    const clearArchivedAnchor =
      'clearArchivedCurrent(){const current=this.mainReference?.sessionId;if(current===void 0||!this.workspaces.list.getSnapshot().archivedSessionIds.includes(current))return false;this.clearMain();return true}';
    const clearArchivedPrev =
      'clearArchivedCurrent(){const current=this.mainReference?.sessionId;const wsSnap=this.workspaces.list.getSnapshot();if(current===void 0||!wsSnap.archivedSessionIds.includes(current))return false;this.clearMain();const tabStore=globalThis.__dshBrowserTabsStore;const sessSnap=this.sessions.list.getSnapshot();const archivedSet=new Set(wsSnap.archivedSessionIds);const closedSet=tabStore?.closedIds??new Set;const remaining=sessSnap.ids.filter(id=>id!==current&&!archivedSet.has(id)&&!closedSet.has(id)&&sessSnap.byId[id]?.origin!==`subagent`);if(remaining.length>0){this.openSession(remaining[remaining.length-1])}else{this.startSession(wsSnap.items[0]?.workspaceId,{reuseBlank:false})}return true}';
    const clearArchivedNext =
      'clearArchivedCurrent(){const current=this.mainReference?.sessionId;const wsSnap=this.workspaces.list.getSnapshot();if(current===void 0||!wsSnap.archivedSessionIds.includes(current))return false;this.clearMain();const tabStore=globalThis.__dshBrowserTabsStore;const gStore=globalThis.__dshGroupHubStore;const sessSnap=this.sessions.list.getSnapshot();const archivedSet=new Set(wsSnap.archivedSessionIds);const closedSet=tabStore?.closedIds??new Set;const remaining=sessSnap.ids.filter(id=>id!==current&&!archivedSet.has(id)&&!closedSet.has(id)&&sessSnap.byId[id]?.origin!==`subagent`&&!gStore?.getRoomForSession?.(id));if(remaining.length>0){this.openSession(remaining[remaining.length-1])}else{const openRoomTab=tabStore?.order?.find?.(t=>typeof t===`string`&&t.startsWith(`__room__:`)&&!closedSet.has(t));if(openRoomTab&&gStore?.enterGroupRoom){gStore.enterGroupRoom(openRoomTab.slice(`__room__:`.length),{workspaces:wsSnap.items,startSession:(w,o)=>this.startSession(w,o),open:s=>this.openSession(s),list:sessSnap})}else if(tabStore){tabStore.activeSessionId=``;tabStore.optimisticActiveId=void 0;if(!(gStore?.rooms?.some?.(r=>r?.id&&!closedSet.has(`__room__:`+r.id)))){tabStore.noTabsHomeMode=true}tabStore.emit(true)}}return true}';
    replaceOnce(clearArchivedAnchor, clearArchivedNext);
    replaceOnce(clearArchivedPrev, clearArchivedNext);

    replaceOnce(
      'clearMain(){const previous=this.mainReference;this.mainReference=void 0;this.selection.set({});previous?.release();this.ctx.layout.selectPanel(null)}',
      'clearMain(){const previous=this.mainReference;this.mainReference=void 0;globalThis.__dshMainRetainedSessionId=void 0;globalThis.__dshActiveSessionId=void 0;this.selection.set({});previous?.release();globalThis.__dshPublishMain?.();this.ctx.layout.selectPanel(null)}',
    );

    const replaceMainAnchor =
      'replaceMain(target,signal,panel,beforeOpen){signal.throwIfAborted();const reference=this.sessions.retain(target,{source:`mainView`});try{signal.throwIfAborted();beforeOpen?.(reference.sessionId);if(signal.aborted){reference.release();return}const subagentAddress=typeof target===`string`?this.sessions.subagentAddress(reference.sessionId):target;this.selection.set({sessionId:reference.sessionId,...subagentAddress===void 0?{}:{subagentAddress}})}catch(error){reference.release();throw error}const previous=this.mainReference;this.mainReference=reference;previous?.release();if(panel===`reveal`)this.ctx.layout.selectPanel(null)}';
    const replaceMainPrev =
      'replaceMain(target,signal,panel,beforeOpen){signal.throwIfAborted();const reference=this.sessions.retain(target,{source:`mainView`});try{signal.throwIfAborted();globalThis.__dshBrowserTabsStore?.resolveOptimisticTab?.(reference.sessionId);globalThis.__dshGroupHubStore?.syncActiveTabSession?.(reference.sessionId);beforeOpen?.(reference.sessionId);if(signal.aborted){reference.release();return}const subagentAddress=typeof target===`string`?this.sessions.subagentAddress(reference.sessionId):target;this.selection.set({sessionId:reference.sessionId,...subagentAddress===void 0?{}:{subagentAddress}})}catch(error){reference.release();throw error}const previous=this.mainReference;this.mainReference=reference;globalThis.__dshMainRetainedSessionId=reference.sessionId;globalThis.__dshActiveSessionId=reference.sessionId;const tabStore=globalThis.__dshBrowserTabsStore;if(tabStore){tabStore.closedIds.delete(reference.sessionId);if(!tabStore.order.includes(reference.sessionId))tabStore.order.push(reference.sessionId);tabStore.activeSessionId=reference.sessionId;tabStore.optimisticActiveId=void 0;tabStore.emit(true)}previous?.release();globalThis.__dshPublishMain?.();if(panel===`reveal`)this.ctx.layout.selectPanel(null)}';
    const replaceMainPrev2 =
      'replaceMain(target,signal,panel,beforeOpen){signal.throwIfAborted();const reference=this.sessions.retain(target,{source:`mainView`});const prevSessionId=this.mainReference?.sessionId;try{signal.throwIfAborted();globalThis.__dshBrowserTabsStore?.resolveOptimisticTab?.(reference.sessionId);globalThis.__dshGroupHubStore?.syncActiveTabSession?.(reference.sessionId);beforeOpen?.(reference.sessionId);if(signal.aborted){reference.release();return}const subagentAddress=typeof target===`string`?this.sessions.subagentAddress(reference.sessionId):target;this.selection.set({sessionId:reference.sessionId,...subagentAddress===void 0?{}:{subagentAddress}})}catch(error){reference.release();throw error}const previous=this.mainReference;this.mainReference=reference;globalThis.__dshMainRetainedSessionId=reference.sessionId;globalThis.__dshActiveSessionId=reference.sessionId;if(prevSessionId&&prevSessionId!==reference.sessionId){globalThis.__dshTriggerSessionTransition?.(prevSessionId,reference.sessionId,`sidebar`)}const tabStore=globalThis.__dshBrowserTabsStore;if(tabStore){tabStore.closedIds.delete(reference.sessionId);if(!tabStore.order.includes(reference.sessionId))tabStore.order.push(reference.sessionId);tabStore.activeSessionId=reference.sessionId;tabStore.optimisticActiveId=void 0;tabStore.emit(true)}previous?.release();globalThis.__dshPublishMain?.();if(panel===`reveal`)this.ctx.layout.selectPanel(null)}';
    const replaceMainNext =
      'replaceMain(target,signal,panel,beforeOpen){signal.throwIfAborted();const reference=this.sessions.retain(target,{source:`mainView`});const prevSessionId=this.mainReference?.sessionId;try{signal.throwIfAborted();globalThis.__dshBrowserTabsStore?.resolveOptimisticTab?.(reference.sessionId);globalThis.__dshGroupHubStore?.syncActiveTabSession?.(reference.sessionId);beforeOpen?.(reference.sessionId);if(signal.aborted){reference.release();return}const subagentAddress=typeof target===`string`?this.sessions.subagentAddress(reference.sessionId):target;this.selection.set({sessionId:reference.sessionId,...subagentAddress===void 0?{}:{subagentAddress}})}catch(error){reference.release();throw error}const previous=this.mainReference;this.mainReference=reference;globalThis.__dshMainRetainedSessionId=reference.sessionId;globalThis.__dshActiveSessionId=reference.sessionId;if(prevSessionId&&prevSessionId!==reference.sessionId){globalThis.__dshTriggerSessionTransition?.(prevSessionId,reference.sessionId,`sidebar`)}const tabStore=globalThis.__dshBrowserTabsStore;if(tabStore){const boundRoom=globalThis.__dshGroupHubStore?.getRoomForSession?.(reference.sessionId);const orderKey=boundRoom?`__room__:`+boundRoom:reference.sessionId;tabStore.closedIds.delete(orderKey);if(!boundRoom)tabStore.closedIds.delete(reference.sessionId);if(!tabStore.order.includes(orderKey))tabStore.order.push(orderKey);tabStore.activeSessionId=reference.sessionId;tabStore.optimisticActiveId=void 0;tabStore.emit(true)}previous?.release();globalThis.__dshPublishMain?.();if(panel===`reveal`)this.ctx.layout.selectPanel(null)}';
    replaceOnce(replaceMainAnchor, replaceMainNext);
    replaceOnce(replaceMainPrev, replaceMainNext);
    replaceOnce(replaceMainPrev2, replaceMainNext);

    replaceOnce(
      'openSession(target){this.replaceMain(target,this.lifetime.signal,`reveal`)}',
      'openSession(target){if(!target)return;const nav=AbortSignal.any([this.ctx.layout.beginNavigation(),this.lifetime.signal]);this.replaceMain(target,nav,`reveal`)}',
    );

    replaceOnce(
      'const renameSession=async(sessionId,title)=>{const result=await sessions.using(sessionId,{source:`workspaceOperation`},reference=>reference.binding.session.rename(title));if(!result.ok)throw new Error(result.error.message)};',
      'const renameSession=async(sessionId,title)=>{globalThis.__dshBrowserTabsStore?.setCustomTitle?.(sessionId,title);const result=await sessions.using(sessionId,{source:`workspaceOperation`},reference=>reference.binding.session.rename(title));if(!result.ok)throw new Error(result.error.message)};',
    );

    if (wsChanged) {
      fs.writeFileSync(uiWorkspaceClientPath, wsCode, 'utf8');
    }
  }

  // 9. dsh-client-ui-renderer/lib/client.js:
  //    - Keep the outer conversation shell (`main.conversation`, `conversation.header`, main
  //      `conversation.content`), hero preset button (`conversation.hero.agentPreset`), and
  //      composer card (`conversation.composer.bar`, `conversation.input.attachments`) persistently
  //      mounted across session switches so switching sessions never triggers a DOM unmount/flash.
  const uiRendererClientPath = path.join(nmScopeDir, 'dsh-client-ui-renderer/lib/client.js');
  if (fs.existsSync(uiRendererClientPath)) {
    let rCode = fs.readFileSync(uiRendererClientPath, 'utf8');
    let rChanged = false;

    const sessionMaybeAnchor =
      'function SessionMaybeEntry({entry,ownerProps,slotKey,slotInjected,hookContext,hasHookContext,children}){const binding=useScopeBinding();const epoch=useMaybeIncarnation(binding);return(0,react_jsx_runtime.jsx)(SessionMaybeEntryBody,{entry,ownerProps,binding,slotKey,slotInjected,hookContext,hasHookContext,children},epoch)}';
    const sessionMaybePrev =
      'function SessionMaybeEntry({entry,ownerProps,slotKey,slotInjected,hookContext,hasHookContext,children}){const binding=useScopeBinding();const epoch=useMaybeIncarnation(binding);const keepMounted=slotKey===`main.conversation`||slotKey===`conversation.header`;return(0,react_jsx_runtime.jsx)(SessionMaybeEntryBody,{entry,ownerProps,binding,slotKey,slotInjected,hookContext,hasHookContext,children},keepMounted?`stable`:epoch)}';
    const sessionMaybeReplace =
      'function SessionMaybeEntry({entry,ownerProps,slotKey,slotInjected,hookContext,hasHookContext,children}){const binding=useScopeBinding();const epoch=useMaybeIncarnation(binding);const keepMounted=slotKey===`main.conversation`||slotKey===`conversation.header`||slotKey===`conversation.hero.agentPreset`||slotKey===`conversation.composer.bar`||slotKey===`conversation.input.attachments`;return(0,react_jsx_runtime.jsx)(SessionMaybeEntryBody,{entry,ownerProps,binding,slotKey,slotInjected,hookContext,hasHookContext,children},keepMounted?`stable`:epoch)}';
    if (rCode.includes(sessionMaybeAnchor)) {
      rCode = rCode.replace(sessionMaybeAnchor, sessionMaybeReplace);
      rChanged = true;
    } else if (rCode.includes(sessionMaybePrev)) {
      rCode = rCode.replace(sessionMaybePrev, sessionMaybeReplace);
      rChanged = true;
    }

    const factoryOccAnchor =
      'function FactoryOccurrence({definition,inputProps,selected,caller,binding,maybeEpoch}){if(definition.scope===`root`)return(0,react_jsx_runtime.jsx)(FactoryOccurrenceBody,{definition,inputProps,selected,caller});if(definition.scope===`session`){if(binding.key===void 0)throw new SlotAssemblyError(`strict session factory \'${definition.name}\' rendered without a scope binding`);return(0,react_jsx_runtime.jsx)(FactoryOccurrenceBody,{definition,inputProps,selected,caller,scopeBinding:binding},sessionGenerationKeyOf(binding))}return(0,react_jsx_runtime.jsx)(FactoryOccurrenceBody,{definition,inputProps,selected,caller,scopeBinding:binding},maybeEpoch)}';
    const factoryOccReplace =
      'function FactoryOccurrence({definition,inputProps,selected,caller,binding,maybeEpoch}){if(definition.scope===`root`)return(0,react_jsx_runtime.jsx)(FactoryOccurrenceBody,{definition,inputProps,selected,caller});if(definition.scope===`session`){if(binding.key===void 0)throw new SlotAssemblyError(`strict session factory \'${definition.name}\' rendered without a scope binding`);return(0,react_jsx_runtime.jsx)(FactoryOccurrenceBody,{definition,inputProps,selected,caller,scopeBinding:binding},sessionGenerationKeyOf(binding))}const stableMain=definition.name===`conversation.content`&&inputProps?.variant===`main`;return(0,react_jsx_runtime.jsx)(FactoryOccurrenceBody,{definition,inputProps,selected,caller,scopeBinding:binding},stableMain?`stable`:maybeEpoch)}';
    if (rCode.includes(factoryOccAnchor)) {
      rCode = rCode.replace(factoryOccAnchor, factoryOccReplace);
      rChanged = true;
    }

    const scopeIdAnchor =
      'const scopeIdentity=definition.scope===`root`?`root`:definition.scope===`session`?binding.key===void 0?`session:absent`:`session:${sessionGenerationKeyOf(binding)}`:`session-maybe:${maybeEpoch}`;';
    const scopeIdReplace =
      'const scopeIdentity=definition.scope===`root`?`root`:definition.scope===`session`?binding.key===void 0?`session:absent`:`session:${sessionGenerationKeyOf(binding)}`:name===`conversation.content`&&inputProps?.variant===`main`?`session-maybe:stable`:`session-maybe:${maybeEpoch}`;';
    if (rCode.includes(scopeIdAnchor)) {
      rCode = rCode.replace(scopeIdAnchor, scopeIdReplace);
      rChanged = true;
    }

    if (rChanged) {
      fs.writeFileSync(uiRendererClientPath, rCode, 'utf8');
    }
  }

  // 10. dsh-client-ui-agent-preset/lib/client.js:
  //     - Preserve the last-ready preset label/options across brief async `seat.load()` windows
  //       when switching sessions so `.cubgiG_seat` never vanishes for a frame and pops back in.
  const uiAgentPresetClientPath = path.join(nmScopeDir, 'dsh-client-ui-agent-preset/lib/client.js');
  if (fs.existsSync(uiAgentPresetClientPath)) {
    let apCode = fs.readFileSync(uiAgentPresetClientPath, 'utf8');
    const apAnchor =
      'const options=(0,react.useMemo)(()=>state.options.filter(option=>developerTools||!requiresCodingTools(option)),[state.options,developerTools]);(0,react.useEffect)(()=>{setOpen(false)},[developerTools,options.length]);const chosen=state.options.find(option=>option.id===state.current);const label=(chosen===void 0?void 0:presetDisplayText(chosen,t))?.name??state.current;const ready=state.options.length>0&&state.current!==``;';
    const apReplace =
      'const rawOptions=(0,react.useMemo)(()=>state.options.filter(option=>developerTools||!requiresCodingTools(option)),[state.options,developerTools]);const lastReadyRef=(0,react.useRef)(null);const liveReady=state.options.length>0&&state.current!==``;const chosen=state.options.find(option=>option.id===state.current);const liveLabel=(chosen===void 0?void 0:presetDisplayText(chosen,t))?.name??state.current;if(liveReady){lastReadyRef.current={options:rawOptions,label:liveLabel,current:state.current}}const options=liveReady?rawOptions:lastReadyRef.current?.options??rawOptions;const label=liveReady?liveLabel:lastReadyRef.current?.label??liveLabel;const ready=liveReady||lastReadyRef.current!==null;(0,react.useEffect)(()=>{setOpen(false)},[developerTools,options.length,sessionId]);';
    if (apCode.includes(apAnchor)) {
      apCode = apCode.replace(apAnchor, apReplace);
      fs.writeFileSync(uiAgentPresetClientPath, apCode, 'utf8');
    }
  }
}
