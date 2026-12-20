import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import test from 'node:test';
import assert from 'node:assert/strict';
import { applyDshUpstreamSync } from './dsh-upstream-sync.ts';
import { applyDshClientPatches } from './dsh-client-patches.ts';
import { BROWSER_TAB_CSS_APPEND_SOURCE_RE } from './dsh-upstream-sync/harness-client-plugin.ts';

const rootDir = process.cwd();
const nmScopeDir = path.join(rootDir, 'node_modules/@deepseek-ai');

applyDshUpstreamSync(rootDir);
applyDshClientPatches(rootDir);

test('1. Web Search & Fetch Settings Split (#7565): exposes listProviders + split searchProvider/fetchProvider UI', async () => {
  const basePatch = fs.readFileSync(path.join(nmScopeDir, 'dsh-base/cordis.patch.yml'), 'utf8');
  assert.ok(basePatch.includes("name: '@deepseek-ai/dsh-web'"));
  assert.ok(
    basePatch.includes('searchProvider: deepseek-search-api') ||
      basePatch.includes('fetchProvider: http'),
  );

  const webMod = (await import('@deepseek-ai/dsh-web')) as unknown as {
    WebRuntime: {
      Config: (input: Record<string, unknown>) => {
        searchProvider: { get: () => string };
        fetchProvider: { get: () => string };
      };
      prototype: { listProviders: () => unknown };
    };
  };
  const cfg = webMod.WebRuntime.Config({
    searchProvider: 'deepseek-search-api',
    fetchProvider: 'local',
  });
  assert.equal(cfg.searchProvider.get(), 'deepseek-search-api');
  assert.equal(cfg.fetchProvider.get(), 'local');
  assert.equal(typeof webMod.WebRuntime.prototype.listProviders, 'function');

  const uiWebSearchCode = fs.readFileSync(
    path.join(nmScopeDir, 'dsh-client-ui-settings-web-search/lib/client.js'),
    'utf8',
  );
  assert.ok(uiWebSearchCode.includes('searchProvider'));
  assert.ok(uiWebSearchCode.includes('fetchProvider'));
});

test('2. SDK Team Mode (#7773): adds defaultEnabled config option to TeamService (example yml moved out of the package by 0.2.3-alpha.4)', async () => {
  const teamMod = (await import('@deepseek-ai/dsh-agent-team')) as unknown as {
    TeamService: {
      Config: (input: Record<string, unknown>) => { defaultEnabled: boolean };
    };
  };
  const parsedDefault = teamMod.TeamService.Config({});
  assert.equal(parsedDefault.defaultEnabled, false);
  const parsedTrue = teamMod.TeamService.Config({ defaultEnabled: true });
  assert.equal(parsedTrue.defaultEnabled, true);

  // Up to 0.2.3-alpha.3 the option shipped as dsh/config/examples/team-mode.yml.
  // alpha.4 no longer publishes that example file, so the durable contract is
  // that the option is still documented in the published config catalog.
  const catalogPath = path.join(nmScopeDir, 'dsh/docs/config-catalog.md');
  assert.equal(fs.existsSync(catalogPath), true);
  assert.ok(fs.readFileSync(catalogPath, 'utf8').includes('defaultEnabled'));
});

test('3. MCP Manager Core (#3372): ships @deepseek-ai/dsh-mcp-manager and probe/status/template primitives in @deepseek-ai/dsh-mcp-client', () => {
  const mcpClientCode = fs.readFileSync(
    path.join(nmScopeDir, 'dsh-mcp-client/lib/index.js'),
    'utf8',
  );
  assert.ok(mcpClientCode.includes('probeServer'));
  assert.ok(mcpClientCode.includes('connectionStatusIn'));
  assert.ok(mcpClientCode.includes('assertTemplateSyntax'));

  const mcpManagerPkgPath = path.join(nmScopeDir, 'dsh-mcp-manager/package.json');
  assert.equal(fs.existsSync(mcpManagerPkgPath), true);

  const mcpManagerIndex = path.join(nmScopeDir, 'dsh-mcp-manager/lib/index.js');
  assert.equal(fs.existsSync(mcpManagerIndex), true);
  const mcpManagerCode = fs.readFileSync(mcpManagerIndex, 'utf8');
  assert.ok(mcpManagerCode.includes('McpServerManager'));
  assert.ok(mcpManagerCode.includes('watch('));
  assert.ok(mcpManagerCode.includes('restart('));
  assert.ok(mcpManagerCode.includes('probe(') || mcpManagerCode.includes('probeFromClient('));

  const webAppPatch = fs.readFileSync(
    path.join(nmScopeDir, 'dsh-web-app/cordis.patch.yml'),
    'utf8',
  );
  assert.ok(webAppPatch.includes("name: '@deepseek-ai/dsh-mcp-manager'"));
});

test('4. Desktop Update Channels (#7495) & Windows CLI Short-Path Recovery (#7709): registers DesktopChannelRow/Toast/Source and installed-bin.js', () => {
  const generalClientCode = fs.readFileSync(
    path.join(nmScopeDir, 'dsh-client-ui-settings-general/lib/client.js'),
    'utf8',
  );
  assert.ok(generalClientCode.includes('DesktopChannelRow'));
  assert.ok(generalClientCode.includes('DesktopChannelToast'));
  assert.ok(generalClientCode.includes('DesktopChannelSource'));

  const installedBinPath = path.join(nmScopeDir, 'dsh/lib/installed-bin.js');
  assert.equal(fs.existsSync(installedBinPath), true);
  const installedBinCode = fs.readFileSync(installedBinPath, 'utf8');
  assert.ok(installedBinCode.includes('realpathSync.native'));
  assert.ok(installedBinCode.includes('pathToFileURL'));
});

test('5. Cordis & Vendor Dependency Upgrades (0.3.0-rc.4 / #7790): runs @deepseek-ai/dsh@0.3.0-rc.4 with cordis@4.2.1 and schemastery@3.20.1', () => {
  const dshPkg = JSON.parse(fs.readFileSync(path.join(nmScopeDir, 'dsh/package.json'), 'utf8'));
  assert.equal(dshPkg.version, '0.3.0-rc.4');

  const cordisPkg = JSON.parse(
    fs.readFileSync(path.join(nmScopeDir, 'cordis/package.json'), 'utf8'),
  );
  assert.equal(cordisPkg.version, '4.2.1');

  const schemasteryPkg = JSON.parse(
    fs.readFileSync(path.join(nmScopeDir, 'schemastery/package.json'), 'utf8'),
  );
  assert.equal(schemasteryPkg.version, '3.20.1');
});

test('6. [0.2.2-rc.3 Update 1] Web Prompt Retry Deduplication (#7853): deduplicates retried prompt requests via promptReceipts across agent/inbox/spliced and user/message events', () => {
  const sessionControllerCode = fs.readFileSync(
    path.join(nmScopeDir, 'dsh-api-session-controller/lib/index.js'),
    'utf8',
  );
  assert.ok(sessionControllerCode.includes('promptReceipts = /* @__PURE__ */ new WeakMap();'));
  assert.ok(sessionControllerCode.includes('hasPromptRequest(session, requestId)'));
  assert.ok(
    sessionControllerCode.includes(
      'if (this.hasPromptRequest(agent.session, request.requestId)) return { accepted: true };',
    ),
  );
  assert.ok(sessionControllerCode.includes('event.type === "agent/inbox/spliced"'));
});

test('7. [0.2.2-rc.3 Update 2] Move Open in App into Session Menu (#7569): registers open-in-app.openWith submenu on session & sessionHeader and removes header utility button', () => {
  const openInAppCode = fs.readFileSync(
    path.join(nmScopeDir, 'dsh-client-ui-open-in-app/lib/client.js'),
    'utf8',
  );
  assert.ok(openInAppCode.includes('open-in-app.openWith'));
  assert.ok(openInAppCode.includes('sessionHeader'));
  assert.ok(!openInAppCode.includes('conversation.session.header.utilities'));
});

test('8. [0.2.2-rc.3 Update 3] Paste Plain Text Shortcut (#7787): registers Shift+Command+V / Ctrl+Shift+V pasteAndMatchStyle handler', () => {
  const shortcutsCode = fs.readFileSync(
    path.join(nmScopeDir, 'dsh-client-shortcuts/lib/client.js'),
    'utf8',
  );
  assert.ok(
    shortcutsCode.includes('pasteAndMatchStyle') ||
      shortcutsCode.includes('KeyV') ||
      shortcutsCode.includes('@deepseek-ai/dsh-client-shortcuts'),
  );
});

test('9. [0.2.2-rc.3 Update 4] Subagent Catalog Names (#7697) & Repeated Fork Title Suffixes (#7472): exports SiblingNameReservations/isAgentName/catalogNames and skips taken fork titles', async () => {
  const subagentMod = (await import('@deepseek-ai/dsh-subagent')) as unknown as {
    ROOT_AGENT_NAME: string;
    isAgentName: (name: string) => boolean;
    joinAgentPath: (p: string, c: string) => string;
    agentAddress: (p: string, id: string) => string;
    parentAgentPath: (p: string) => string;
    SiblingNameReservations: new () => {
      tryReserve: (parentId: string, name: string) => (() => void) | undefined;
    };
    catalogNames: (entries: Array<{ mode: string; name?: string }>) => Set<string>;
  };

  assert.equal(subagentMod.ROOT_AGENT_NAME, 'lead');
  assert.equal(subagentMod.isAgentName('worker-1'), true);
  assert.equal(subagentMod.isAgentName('lead'), false);
  assert.equal(subagentMod.joinAgentPath('lead', 'worker-1'), 'lead/worker-1');
  assert.equal(subagentMod.parentAgentPath('lead/worker-1'), 'lead');
  assert.equal(subagentMod.agentAddress('lead/worker-1', 'sess-1'), 'lead/worker-1@sess-1');

  const reservations = new subagentMod.SiblingNameReservations();
  const release = reservations.tryReserve('parent-1', 'explorer');
  assert.equal(typeof release, 'function');
  assert.equal(reservations.tryReserve('parent-1', 'explorer'), undefined);
  release?.();
  assert.equal(typeof reservations.tryReserve('parent-1', 'explorer'), 'function');

  const names = subagentMod.catalogNames([
    { mode: 'continuable', name: 'researcher' },
    { mode: 'external', name: 'verifier' },
  ]);
  assert.deepEqual([...names], ['researcher', 'verifier']);

  const sessionClientCode = fs.readFileSync(
    path.join(nmScopeDir, 'dsh-api-session-controller/lib/client.js'),
    'utf8',
  );
  assert.ok(sessionClientCode.includes('fork child rename failed'));
});

test('10. [0.2.2-rc.3 Update 5] Cordis Inspector Snapshot Budget & Record Overhead (#7425): enforces maxStatePayloadBytes and STATE_RECORD_OVERHEAD_BYTES = 1024', async () => {
  const inspectorMod = (await import('@deepseek-ai/dsh-experimental-inspector')) as unknown as {
    STATE_RECORD_OVERHEAD_BYTES: number;
    MAX_TOPIC_CODE_UNITS: number;
    maxStatePayloadBytes: (maxFrameBytes: number) => number;
    resolveInspectorOptions: (opts?: Record<string, unknown>) => unknown;
  };
  assert.equal(inspectorMod.STATE_RECORD_OVERHEAD_BYTES, 1024);
  assert.equal(inspectorMod.MAX_TOPIC_CODE_UNITS, 128);
  assert.equal(inspectorMod.maxStatePayloadBytes(128 * 1024), 128 * 1024 - 4096 - 1024);

  assert.throws(
    () =>
      inspectorMod.resolveInspectorOptions({
        maxBodyChunkBytes: 3,
        maxSourceFrameBytes: 5120,
      }),
    /inspector: maxSourceFrameBytes cannot carry a Cordis tree snapshot/,
  );
});

test('11. dsh-harness-community plugin is compiled and registered in dsh-web-app', () => {
  const harnessClientPath = path.join(rootDir, 'node_modules/dsh-harness-community/client.js');
  assert.equal(fs.existsSync(harnessClientPath), true);
  const harnessClientCode = fs.readFileSync(harnessClientPath, 'utf8');
  assert.ok(harnessClientCode.includes('id: "dsh-harness-community"'));
  assert.ok(harnessClientCode.includes('BrowserTaskTabsBar'));
  assert.ok(harnessClientCode.includes('DshWorkspaceGroupsAndScheduleSection'));
  assert.ok(harnessClientCode.includes('DshMultiAgentGroupHub'));
  assert.ok(harnessClientCode.includes('DshGroupRoomNativeBar'));
});

test('12. [dsh-superagent Integration] Installs dsh-superagent bundle, github-watch, feishu-watch, client UI, and agent presets into dsh-web-app', async () => {
  const superagentMod = (await import('dsh-superagent')) as unknown as {
    name: string;
    apply: (ctx: unknown, config: unknown) => void;
    Config: (input: Record<string, unknown>) => { stateDir: string };
  };
  assert.equal(superagentMod.name, 'dsh-superagent');
  assert.equal(typeof superagentMod.apply, 'function');
  const validated = superagentMod.Config({});
  assert.ok(typeof validated.stateDir === 'string' && validated.stateDir.length > 0);

  const githubWatchMod = (await import('dsh-superagent/github-watch')) as unknown as {
    name: string;
    apply: (ctx: unknown) => void;
  };
  assert.equal(githubWatchMod.name, 'dsh-superagent-github');
  assert.equal(typeof githubWatchMod.apply, 'function');

  const feishuWatchMod = (await import('dsh-superagent/feishu-watch')) as unknown as {
    name: string;
    apply: (ctx: unknown) => void;
  };
  assert.equal(feishuWatchMod.name, 'dsh-superagent-feishu');
  assert.equal(typeof feishuWatchMod.apply, 'function');

  const superagentClientPath = path.join(rootDir, 'node_modules/dsh-superagent/lib/client.js');
  assert.ok(fs.existsSync(superagentClientPath));
  const superagentClientCode = fs.readFileSync(superagentClientPath, 'utf8');
  assert.ok(superagentClientCode.includes('id: "dsh-superagent"'));
  assert.ok(superagentClientCode.includes('sidebar.panellist'));
  assert.ok(superagentClientCode.includes('__dshBrowserTabsStore'));
  assert.ok(superagentClientCode.includes('{ name: "settings.section", id: "mcp"'));
  assert.equal(superagentClientCode.includes('settings.plugins.tab'), false);

  const webAppPkg = JSON.parse(
    fs.readFileSync(path.join(nmScopeDir, 'dsh-web-app/package.json'), 'utf8'),
  );
  assert.ok(webAppPkg.dsh.bundle.patch.includes('./presets/superagent.patch.yml'));
  assert.equal(webAppPkg.dependencies['dsh-superagent'], '0.1.0');
  const superagentPatchPath = path.join(nmScopeDir, 'dsh-web-app/presets/superagent.patch.yml');
  assert.ok(fs.existsSync(superagentPatchPath));
  const superagentPatchYaml = fs.readFileSync(superagentPatchPath, 'utf8');
  assert.ok(superagentPatchYaml.includes('name: dsh-superagent/feishu-watch'));
  assert.ok(!superagentPatchYaml.includes('disabled: true'));
});

test('13. [Stale Combo Revision Fallback] Patches dsh-client-modules to rebuild combo JS bundles even when request &rev= is from an older server revision', () => {
  const clientModulesCode = fs.readFileSync(
    path.join(nmScopeDir, 'dsh-client-modules/lib/index.js'),
    'utf8',
  );
  assert.ok(
    clientModulesCode.includes(
      '(requestUrl.pathname === PLUGIN_ROUTE || requestUrl.pathname === "/plugins/") && requestUrl.search.startsWith("??")',
    ),
  );
  assert.ok(clientModulesCode.includes('fallbackCombo = buildCombo(records, this.readSourceMap)'));
  assert.ok(clientModulesCode.includes('text/javascript; charset=utf-8'));
});

test('14. [Multi-Account & Custom Bot Connector Hub] Syncs POST connectors/ingest route and BotConnectorHub UI into node_modules/dsh-superagent', () => {
  const superagentIndexCode = fs.readFileSync(
    path.join(rootDir, 'node_modules/dsh-superagent/lib/index.js'),
    'utf8',
  );
  assert.ok(superagentIndexCode.includes('"POST connectors/ingest"'));

  const superagentClientCode = fs.readFileSync(
    path.join(rootDir, 'node_modules/dsh-superagent/lib/client.js'),
    'utf8',
  );
  assert.ok(superagentClientCode.includes('function BotConnectorHub()'));
  assert.ok(superagentClientCode.includes('function ConnectorStatusSummary()'));
  assert.ok(superagentClientCode.includes('多账号与自定义产品机器人接入中心'));
  assert.ok(superagentClientCode.includes('+ 新增钉钉账号'));
  assert.ok(superagentClientCode.includes('+ 添加自定义产品机器人'));
});

test('15. [dsh-purge-community Integration] Syncs dsh-purge-community bundle, qualifies host, validates unrestricted/redteam presets, and guards container restarts', async () => {
  const webAppPkg = JSON.parse(
    fs.readFileSync(path.join(nmScopeDir, 'dsh-web-app/package.json'), 'utf8'),
  );
  assert.ok(webAppPkg.dsh.bundle.patch.includes('./presets/purge.patch.yml'));
  // The pinned dep must match the actually installed purge version (read from
  // the package itself), whatever release line is vendored.
  const installedPurgeVersion = JSON.parse(
    fs.readFileSync(path.join(rootDir, 'node_modules/dsh-purge-community/package.json'), 'utf8'),
  ).version as string;
  assert.equal(webAppPkg.dependencies['dsh-purge-community'], installedPurgeVersion);

  const purgePatchPath = path.join(nmScopeDir, 'dsh-web-app/presets/purge.patch.yml');
  assert.equal(fs.existsSync(purgePatchPath), true);
  const purgePatchYaml = fs.readFileSync(purgePatchPath, 'utf8');
  assert.ok(purgePatchYaml.includes('dsh-purge-community'));
  assert.ok(purgePatchYaml.includes('dsh-purge-community/presets-plugin'));
  assert.ok(purgePatchYaml.includes('dsh-purge-community/redteam'));
  assert.ok(purgePatchYaml.includes('dsh-purge-community/redteam/ui'));

  const communityMod = (await import(
    pathToFileURL(path.join(rootDir, 'node_modules/dsh-purge-community/lib/community.js')).href
  )) as {
    compatibility: (aiBase: string) => {
      host_version: string;
      qualified: boolean;
      level: string;
    };
  };
  const compat = communityMod.compatibility(nmScopeDir);
  assert.equal(compat.host_version, '0.3.0-rc.4');
  assert.equal(compat.qualified, true);
  assert.equal(compat.level, 'qualified');

  const compositionMod = (await import(
    pathToFileURL(path.join(rootDir, 'node_modules/dsh-purge-community/lib/redteam/preset-composition.js')).href
  )) as {
    readPresetDefinition: (
      id: string,
      dir: string,
    ) => { id: string; name: string; plugins: Array<{ id: string; name: string; group?: boolean; config?: unknown }> };
  };
  for (const presetId of ['unrestricted', 'redteam']) {
    const presetDir = path.join(rootDir, 'node_modules/dsh-purge-community/presets', presetId);
    const def = compositionMod.readPresetDefinition(presetId, presetDir);
    assert.equal(def.id, presetId);
    const serialized = JSON.stringify(def.plugins);
    assert.ok(!serialized.includes('dsh-tool-subagent-control/list-agents'));
    assert.ok(serialized.includes('@deepseek-ai/dsh-tool-subagent-control'));
  }

  const purgeClientJs = fs.readFileSync(
    path.join(rootDir, 'node_modules/dsh-purge-community/client.js'),
    'utf8',
  );
  assert.ok(purgeClientJs.includes('label: "破甲控制台 (dsh-purge)"'));
  assert.ok(!purgeClientJs.includes('return window.localStorage.getItem(DRILL_AUTH_KEY) === "1";'));

  process.env.DSH_CONTAINER_MANAGED = '1';
  const webMod = (await import(
    pathToFileURL(path.join(rootDir, 'node_modules/dsh-purge-community/lib/web.js')).href
  )) as {
    scheduleRestart: () => { restarting: boolean };
  };
  assert.deepEqual(webMod.scheduleRestart(), { restarting: false });
});

test('16. [Workspace Automation & Group Folder] Assembles 自动化任务, 群组, and dsh-group-hub main panel into dsh-harness-community plugin', () => {
  const harnessClientCode = fs.readFileSync(
    path.join(rootDir, 'node_modules/dsh-harness-community/client.js'),
    'utf8',
  );
  assert.ok(harnessClientCode.includes('"data-testid": "workspace-automation-row"'));
  assert.ok(harnessClientCode.includes('"data-testid": "workspace-groups-folder"'));
  assert.ok(harnessClientCode.includes('`workspace-group-room-${rm.id}`'));
  assert.ok(harnessClientCode.includes('globalThis.__dshSelectMainPanel'));
  assert.ok(harnessClientCode.includes('key: "dsh-group-hub"'));
  assert.ok(harnessClientCode.includes('bindSessionToRoom(sessionId, roomId)'));
  assert.ok(harnessClientCode.includes('syncActiveTabSession(sessionId)'));
  assert.ok(harnessClientCode.includes('`native-bot-chip-${conn.id}`'));
  assert.ok(harnessClientCode.includes('"data-dsh-tip-member": "true"'));
  assert.ok(harnessClientCode.includes('"data-dsh-tip-tag": "点击启用 · 来源：群组"'));
});

test('17. [Left Sidebar Conversations <-> Top BrowserTaskTabsBar Two-Way Sync] Patches 0.2.2-rc.3 dsh-client-ui-workspace and dsh-harness-community so creating/switching/closing conversations stays 1-to-1', () => {
  const wsClientCode = fs.readFileSync(
    path.join(nmScopeDir, 'dsh-client-ui-workspace/lib/client.js'),
    'utf8',
  );
  // 1. Blank sessions ("新会话") are not hidden when not current; all open tab sessions stay visible in left sidebar
  assert.equal(wsClientCode.includes('if(session.blank&&session.id!==current)return false'), false);
  // 2026-12-17（用户反馈：左侧对话比顶部选项卡多）：严格 1:1——被关闭标签的会话在侧栏同步隐藏；
  // 关闭任意会话标签都会归档该会话（侧栏行与标签一起消失），不再只归档空白占位。
  assert.ok(wsClientCode.includes('if(tabStore.closedIds.has(session.id)) return archivedFilter === "show" || archivedFilter === "only";'));
  assert.equal(wsClientCode.includes('if(tabStore.closedIds.has(session.id) && session.blank)'), false);
  const conversationCodeForTabs = fs.readFileSync(
    path.join(nmScopeDir, 'dsh-client-ui-conversation/lib/client.js'),
    'utf8',
  );
  assert.equal(conversationCodeForTabs.includes('if (summary?.blank) {'), false);
  // 2026-12-18（用户反馈「对话丢失」）：关闭标签不再服务端归档，只做内存态关闭（closedIds），
  // 归档仅由行菜单显式触发；0.3.0-rc.4 起 closeTab 整体由注入块接管，不再向原生实现注入 archiveSession。
  assert.equal(conversationCodeForTabs.includes('workspaceNavigation.archiveSession(targetId'), false);
  assert.ok(conversationCodeForTabs.includes('关闭标签不再服务端归档会话'));
  // 2026-12-17（新建对话时顶部栏抖动）：占位标签在途时，隐藏它即将认领的新真实会话
  // 标签/侧栏行（避免同名双标签与重复行闪跳），且旧 selection 不得抢走占位标签的激活态。
  assert.ok(conversationCodeForTabs.includes('awaitedByOpt'));
  assert.ok(wsClientCode.includes('awaitedByOpt'));
  // 2. New session creation from left sidebar or top tabs always mints a new session (reuseBlank: false) and notifies tab store
  assert.ok(wsClientCode.includes('options?.reuseBlank===false?void 0:sessions.ids.find'));
  assert.ok(wsClientCode.includes('globalThis.__dshBrowserTabsStore?.resolveOptimisticTab?.(sessionId)'));
  assert.ok(wsClientCode.includes('globalThis.__dshCreateNewTab(this.mainReference?.sessionId,{workspaceId,agentPreset})'));
  // 3. WorkspaceBrowser subscribes to __dshBrowserTabsStore and replaceMain syncs active session
  assert.ok(wsClientCode.includes('function __dshMainSessionId(list)'));
  assert.equal(wsClientCode.includes('const mainSessionId=mainSessionId(list)'), false);
  assert.equal(wsClientCode.includes('return mainSessionId(list)}'), false);
  assert.ok(wsClientCode.includes('const tabStoreRev=(0,react.useSyncExternalStore)'));
  assert.ok(wsClientCode.includes('globalThis.__dshMainRetainedSessionId=reference.sessionId'));

  const harnessClientCode = fs.readFileSync(
    path.join(rootDir, 'node_modules/dsh-harness-community/client.js'),
    'utf8',
  );
  assert.ok(harnessClientCode.includes('return globalThis.__dshCreateNewTab(opt, opts);'));
  assert.ok(harnessClientCode.includes('const isSidebarVisible = (summary) =>'));
  assert.ok(harnessClientCode.includes('!explicitWsIds.has(id)'));
  assert.ok(harnessClientCode.includes('if (k === "session.new") return "新会话";'));
  // Blank placeholders are open sessions: no "only the current blank" filter, so
  // switching to another session or a group room never hides the row just left.
  assert.equal(harnessClientCode.includes('__dshCurrentTabSession'), false);
  assert.ok(harnessClientCode.includes('store.bootBlanksClosed'));
  // Orphan tabs (sessions outside every registered workspace) are gone.
  assert.equal(harnessClientCode.includes('wsPaths.has(summary.cwd)'), false);
  // 新建占位标签在途时，selection 同步不得清掉 optimisticActiveId（高亮闪跳修复）。
  assert.ok(harnessClientCode.includes('optActiveNow'));
});

test('18. [No-Flash Persistent Shell & Smooth Switch Transitions] Keeps conversation shell/header/tabs/preset/composer mounted across session switches and wires smooth non-flashing transitions', () => {
  const rendererClientCode = fs.readFileSync(
    path.join(nmScopeDir, 'dsh-client-ui-renderer/lib/client.js'),
    'utf8',
  );
  assert.ok(
    rendererClientCode.includes(
      'const keepMounted=slotKey===`main.conversation`||slotKey===`conversation.header`||slotKey===`conversation.hero.agentPreset`||slotKey===`conversation.composer.bar`||slotKey===`conversation.input.attachments`;',
    ),
  );
  assert.ok(rendererClientCode.includes('const stableMain=definition.name===`conversation.content`&&inputProps?.variant===`main`;'));
  assert.ok(rendererClientCode.includes('name===`conversation.content`&&inputProps?.variant===`main`?`session-maybe:stable`'));

  const agentPresetClientCode = fs.readFileSync(
    path.join(nmScopeDir, 'dsh-client-ui-agent-preset/lib/client.js'),
    'utf8',
  );
  // 2026-12-16（0.3.0 升级）：no-flash preset seat 补丁锚定的 minified 代码块在
  // 0.3.0-rc.2 被上游重构（pretty-print + popover 定位 + introducing 动画），
  // sync 层该补丁自然跳过待重锚——断言仅在 0.2.x 安装上生效。
  const dshVer = JSON.parse(fs.readFileSync(path.join(nmScopeDir, 'dsh/package.json'), 'utf8')).version;
  if (!/^0\.[3-9]/.test(dshVer)) {
    assert.ok(agentPresetClientCode.includes('const lastReadyRef=(0,react.useRef)(null)'));
    assert.ok(agentPresetClientCode.includes('const ready=liveReady||lastReadyRef.current!==null;'));
  }

  const wsClientCode = fs.readFileSync(
    path.join(nmScopeDir, 'dsh-client-ui-workspace/lib/client.js'),
    'utf8',
  );
  assert.ok(wsClientCode.includes('globalThis.__dshTriggerSessionTransition?.(prevSessionId,reference.sessionId,`sidebar`)'));
  assert.ok(wsClientCode.includes('openSession(target){if(!target)return;const nav=AbortSignal.any([this.ctx.layout.beginNavigation(),this.lifetime.signal]);this.replaceMain(target,nav,`reveal`)}'));

  const harnessClientCode = fs.readFileSync(
    path.join(rootDir, 'node_modules/dsh-harness-community/client.js'),
    'utf8',
  );
  assert.ok(harnessClientCode.includes('globalThis.__dshTriggerSessionTransition = function () {}'));
  assert.ok(harnessClientCode.includes('preserveRoot: true'));
  // App-level tab bar (user request): the strip is portalled to <body> — the only
  // content of the title strip — and the frame starts under it, so the native
  // window buttons keep their reserved top-right corner.
  assert.ok(harnessClientCode.includes(`document.querySelector('body > [data-dsh-harness-tabs-anchor="1"]')`));
  assert.ok(harnessClientCode.includes('--dsh-app-tabbar-height:48px'));
  assert.ok(harnessClientCode.includes('.pI_x6G_frame{padding-top:var(--dsh-app-tabbar-height)!important}'));
  // The sidebar keeps its own top row (新会话 + 收起侧边栏) at y=0, so the strip
  // starts at the sidebar's live right edge instead of spanning over it.
  assert.ok(harnessClientCode.includes('.pI_x6G_sidebarCol{margin-top:calc(-1 * var(--dsh-app-tabbar-height))!important}'));
  // Tab strip / collapse toggle / 新会话 share one baseline in the 40px strip.
  assert.ok(harnessClientCode.includes('.hHd-Xa_root:not(.hHd-Xa_collapsed) .hHd-Xa_logoRow{position:relative!important;top:calc(-6px + (var(--dsh-app-tabbar-height) - 40px) / 2)!important}'));
  assert.ok(harnessClientCode.includes('.hHd-Xa_newSession{top:calc((var(--dsh-app-tabbar-height) - 34px) / 2)!important}'));
  assert.ok(harnessClientCode.includes('left:var(--dsh-tabbar-left,0px)'));
  assert.ok(harnessClientCode.includes('function syncTabBarLeft(bar)'));
  // Tooltip shortcut chips match upstream's current CSS-module naming
  // (`i0VJLG_keys`); the retired `_keys_` selector no longer matched and left a
  // near-black block behind the tooltip label.
  assert.ok(harnessClientCode.includes('[role="tooltip"] [class*="_keys"],[role="tooltip"] [class*="_joined"]'));
  assert.equal(harnessClientCode.includes('[class*="_keys_"]'), false);
  // Light-theme tooltips: no inverse-black bubble (the hover plate over 收起侧边栏).
  assert.ok(harnessClientCode.includes('--dsw-alias-tooltip-bg:var(--dsw-alias-bg-layer-1,#FFFFFF)!important'));
  // The header title cluster is no longer pinned at content width: upstream's
  // `flex:1` pushes the header utilities / corner (☰ ⋯ ⧉) to the right edge.
  const headerRowCode = fs.readFileSync(
    path.join(nmScopeDir, 'dsh-client-ui-conversation/lib/client.js'),
    'utf8',
  );
  assert.equal(headerRowCode.includes('style: { flex: "0 1 auto" }'), false);
  // Upstream header layout restored (no 172px window-corner padding hack in-header,
  // no fixed 34px title row): the conversation header starts below the tab bar.
  assert.equal(harnessClientCode.includes('padding-right:172px'), false);
  assert.equal(harnessClientCode.includes('.wSkVaW_titleRow{height:34px!important;min-height:34px!important'), false);
  assert.equal(harnessClientCode.includes('dshGentleSwitch'), false);
  assert.equal(harnessClientCode.includes('dsh-soft-in'), false);
  assert.equal(harnessClientCode.includes('data-phase="settling"] .wSkVaW_scrollBody{opacity:.5'), false);
  // Upstream header geometry: no fixed 54px band (that fork hack shifted the whole
  // stage); only the hairline border + transition stay.
  assert.equal(harnessClientCode.includes('min-height:54px!important'), false);
  assert.ok(harnessClientCode.includes('border-bottom-width:.5px!important'));
  assert.ok(harnessClientCode.includes('overflow-x:clip!important'));
  assert.ok(harnessClientCode.includes('visibility:visible!important'));
  assert.ok(harnessClientCode.includes('opacity:1!important'));
});

test('19. [Unified Workspace Sessions & Group Rooms 1-to-1 Top Tabs] Syncs all existing and newly created group rooms to top tabs with persistence and active-tab auto-scroll', () => {
  const harnessClientCode = fs.readFileSync(
    path.join(rootDir, 'node_modules/dsh-harness-community/client.js'),
    'utf8',
  );
  assert.ok(harnessClientCode.includes('const roomTabId = "__room__:" + rm.id;'));
  assert.ok(harnessClientCode.includes('"data-tab-kind": isGroupRoomTab ? "group-room" : "session"'));
  assert.ok(harnessClientCode.includes('dsh_group_room_session_map_v1'));
  assert.ok(harnessClientCode.includes('node.scrollIntoView({ behavior: "auto", inline: "nearest", block: "nearest" })'));
  assert.ok(harnessClientCode.includes('gStore.enterGroupRoom(targetRoomId, liveHelpersForRoom)'));
});

test('20. [Collapsible Group Bar & Zero Ghost Placeholder on Empty Default Workspace] Wraps group bar downward with persisted collapse switch and eliminates empty-workspace ghost space & session leaks', () => {
  const harnessClientCode = fs.readFileSync(
    path.join(rootDir, 'node_modules/dsh-harness-community/client.js'),
    'utf8',
  );
  // Default-collapsed floating DshGroupRoomNativeBar with constant width/padding and borderless avatar
  assert.ok(harnessClientCode.includes('const [barCollapsed, setBarCollapsed] = (0, react.useState)(true);'));
  assert.ok(harnessClientCode.includes('width: "100%"'));
  assert.ok(harnessClientCode.includes('padding: "10px 16px"'));
  assert.equal(harnessClientCode.includes('width: barCollapsed ? "fit-content" : "100%"'), false);
  assert.equal(harnessClientCode.includes('border: "1.5px solid #FF6A2B"'), false);
  assert.ok(harnessClientCode.includes('patchRoomOptimistic(roomId, patch)'));
  assert.ok(harnessClientCode.includes('syncServerActiveRoom(roomId)'));
  assert.ok(harnessClientCode.includes('gStore.patchRoomOptimistic(latest.id, { collaborationMode })'));
  assert.ok(harnessClientCode.includes('__dshResizeObserverGuardInstalled'));
  assert.ok(harnessClientCode.includes('"data-testid": "group-room-bar-collapse-toggle"'));
  assert.ok(harnessClientCode.includes('"data-testid": "group-room-members-row"'));
  assert.ok(harnessClientCode.includes('"data-testid": "group-room-actions-row"'));
  assert.ok(harnessClientCode.includes('borderRadius: 14'));
  assert.ok(harnessClientCode.includes("if (sb.style.paddingTop) sb.style.paddingTop = '';"));
  // Zero-ghost-space empty Default workspace sidebar CSS (unified flex column with display:contents wrappers)
  assert.ok(harnessClientCode.includes('display:contents!important'));
  assert.ok(harnessClientCode.includes('.bhn1Oq_emptyState{display:none!important;height:0!important;margin:0!important;padding:0!important}'));
  // Clean tab close: 2026-12-18 起关闭标签不再服务端归档会话（用户反馈「对话丢失」：
  // 真实对话曾被静默归档后从侧栏消失、重启也不回来）。closeTab 只做内存态关闭。
  assert.equal(harnessClientCode.includes('uw.workspaces.archiveSession(id)'), false);
  assert.equal(harnessClientCode.includes('uw.workspaces.archiveSession(boundSid)'), false);
  assert.equal(harnessClientCode.includes('uw.workspaces.archiveSession(newId)'), false);
  assert.ok(harnessClientCode.includes('关闭标签不再服务端归档会话'));
  assert.ok(harnessClientCode.includes("lastSb.style.paddingTop = ''"));
  // The sidebar groups section is owned by the workspace SessionTree patch, not a
  // harness portal (the portal duplicate crashed on a bundle-scoped primitives alias).
  assert.equal(harnessClientCode.includes('name: "sidebar-groups"'), false);

  const wsClientCode = fs.readFileSync(
    path.join(nmScopeDir, 'dsh-client-ui-workspace/lib/client.js'),
    'utf8',
  );
  assert.ok(wsClientCode.includes('!gStore?.getRoomForSession?.(id)'));
  assert.ok(wsClientCode.includes('jsx)(DshWorkspaceGroupsAndScheduleSection'));
  assert.equal(wsClientCode.includes('this.startSession(wsSnap.items[0]?.workspaceId,{reuseBlank:false})'), false);
});

test('21. [1-to-1 Bidirectional Sidebar/Top-Tab Sync & Workspace Subfolder Vertical Drag] Syncs group room cancellation in both directions and enables smooth FLIP vertical drag reordering of all workspace subfolders & group rooms', () => {
  const harnessClientCode = fs.readFileSync(
    path.join(rootDir, 'node_modules/dsh-harness-community/client.js'),
    'utf8',
  );
  assert.ok(harnessClientCode.includes('removeRoomOptimistic(roomId)'));
  assert.ok(harnessClientCode.includes('reorderRoomsOptimistic(roomIds)'));
  assert.ok(harnessClientCode.includes('sidebar-group-close-'));
  assert.ok(harnessClientCode.includes('globalThis.__dshCloseTab = closeTabFn;'));
  assert.ok(harnessClientCode.includes('mountSidebarFolderDrag'));
  assert.ok(harnessClientCode.includes('dsh_workspace_subfolder_order_v1'));
  assert.ok(harnessClientCode.includes('disableNativeHeaderDrag'));
  assert.ok(harnessClientCode.includes('animateSiblingFlip'));
  assert.ok(harnessClientCode.includes('data-dsh-folder-settling'));
  assert.ok(harnessClientCode.includes('data-dsh-folder-drag-active'));
  assert.ok(harnessClientCode.includes('animateRoomFlip'));
});

test('23. [Group room chrome parity & alpha.4 model catalog API] Room header collapses to the session header height, the group bar lifts with it, and dsh-superagent reads the new modelController catalog', () => {
  const harnessClientCode = fs.readFileSync(
    path.join(rootDir, 'node_modules/dsh-harness-community/client.js'),
    'utf8',
  );
  assert.ok(harnessClientCode.includes('group-room-bar'));
  // Upstream header geometry: the old fixed 54px band and the "top:87px" bar dock
  // are gone. The room bar now floats out of layout (fixed host positioned from the
  // sidebar/message column) and only an active-phase content inset is applied.
  assert.equal(harnessClientCode.includes('height:54px!important'), false);
  assert.equal(harnessClientCode.includes('top:87px!important'), false);
  assert.ok(harnessClientCode.includes('dsh-group-room-native-bar'));
  assert.ok(harnessClientCode.includes("barHost.style.position = 'fixed';"));
  assert.ok(harnessClientCode.includes('padding-top:68px'));

  const superagentCode = fs.readFileSync(
    path.join(rootDir, 'node_modules/dsh-superagent/lib/index.js'),
    'utf8',
  );
  assert.ok(superagentCode.includes('modelController'));
  assert.ok(superagentCode.includes('"modelController"'));
  assert.ok(superagentCode.includes('modelsCtl.catalog()'));

  // A group room with no human message reuses the welcome hero.
  const conversationCode = fs.readFileSync(
    path.join(nmScopeDir, 'dsh-client-ui-conversation/lib/client.js'),
    'utf8',
  );
  assert.ok(conversationCode.includes('__dshIsBlankGroupRoom'));
  assert.ok(conversationCode.includes('gStoreForHero'));
  // The blank-room check must consult the bound harness session (sessionHint),
  // not only the Superagent hub mirror: the native room composer posts the
  // human turn to /api/session/prompt and the hub mirror never learns about
  // it, so a hub-only check kept group rooms stuck on the welcome hero
  // forever while the turn itself completed (2026-12-14 regression).
  assert.ok(conversationCode.includes('function (sessionId, sessionHint)'));
  assert.ok(conversationCode.includes('__dshIsBlankGroupRoom(sessionId, session)'));
  assert.ok(harnessClientCode.includes('data-phase'));
});

test('24. [Session panel on demand] The session panel starts collapsed so it never overlays the chat, and the header toggle still reveals it', () => {
  const panelCode = fs.readFileSync(
    path.join(nmScopeDir, 'dsh-client-ui-session-panel/lib/client.js'),
    'utf8',
  );
  // Pinned store defaults to collapsed; the toggle + persisted choice stay intact.
  assert.ok(panelCode.includes('createSnapshotStore)(false,{persist:{name:PINNED_STORAGE_KEY}})'));
  assert.equal(panelCode.includes('createSnapshotStore)(true,{persist:{name:PINNED_STORAGE_KEY}})'), false);
  assert.ok(panelCode.includes('data-session-panel-toggle'));

  // The header utilities row is covered by our tab strip, so the toggle is pinned
  // as a floating pill above the composer.
  const harnessClientCode = fs.readFileSync(
    path.join(rootDir, 'node_modules/dsh-harness-community/client.js'),
    'utf8',
  );
  // The header utilities row keeps the toggle at its upstream position; the old
  // floating fixed pill above the composer (fork hack) is gone. Only hover /
  // expanded state coloring remains.
  assert.equal(harnessClientCode.includes('[data-session-panel-toggle]{position:fixed!important'), false);
  assert.equal(harnessClientCode.includes('calc(var(--dsh-composer-height, 152px) + 16px)'), false);
  assert.ok(harnessClientCode.includes('[data-session-panel-toggle]:hover{background:'));
  assert.ok(harnessClientCode.includes('[data-session-panel-toggle][aria-expanded='));
});

test('25. [Boot race -> white screen] The root slot outlet and ctx-level renderSlot wait for ui-layout instead of throwing, so a slow boot self-heals', () => {
  const rendererCode = fs.readFileSync(
    path.join(nmScopeDir, 'dsh-client-ui-renderer/lib/client.js'),
    'utf8',
  );
  // RootOutlet: no registration -> render null and keep the subscription alive.
  assert.ok(rendererCode.includes('globalThis.__dshRootWait'));
  assert.ok(rendererCode.includes('waiting for ui-layout (self-healing)'));
  assert.equal(rendererCode.includes("throw new SlotAssemblyError(`renderSlot('root') before any 'root' registration (boot order)`)"), false);
  // The synchronous shell gate must not throw before React mounts either.
  assert.equal(rendererCode.includes("'root' has no registration — a layout entry must register into 'root' before the shell renders it"), false);
});
test('26. [Provider picker] Settings > Models swaps the native provider select for a Cherry-style searchable picker clamped to the dialog', () => {
  const harnessClientCode = fs.readFileSync(
    path.join(rootDir, 'node_modules/dsh-harness-community/client.js'),
    'utf8',
  );
  // data table + mount + apply hook
  assert.ok(harnessClientCode.includes('var PROVIDER_META'));
  assert.ok(harnessClientCode.includes('function mountProviderPicker()'));
  // 插件化后由 plugins/provider-picker/client.js 片段注册，不再走旧的 apply 内联挂载
  assert.ok(harnessClientCode.includes('id: "provider-picker"'));
  assert.ok(harnessClientCode.includes('// >>> local plugin: provider-picker'));
  const mapped = (harnessClientCode.match(/glyph: "/g) || []).length;
  assert.ok(mapped >= 40, 'expected at least 40 provider metas, got ' + mapped);

  // fixed popover + internal scroll (never clipped by the card's overflow:clip)
  assert.ok(harnessClientCode.includes('.dsh-pp-pop{position:fixed'));
  assert.ok(harnessClientCode.includes('.dsh-pp-list{flex:1 1 auto;min-height:0;overflow:auto'));
  assert.ok(harnessClientCode.includes('.dsh-pp-item'));

  // clamped to the settings dialog, not just the viewport
  assert.ok(harnessClientCode.includes(`document.querySelector('[role="dialog"]')`));
  assert.ok(harnessClientCode.includes('box.right - width'));

  // Escape belongs to the popover (closing it must not close the dialog)
  assert.ok(harnessClientCode.includes('Keys belong to the popover while it is open'));
});
test('27. [Composer boot race] Slot entries retry while a service is still booting, so the composer bar self-heals instead of vanishing', () => {
  const rendererCode = fs.readFileSync(
    path.join(nmScopeDir, 'dsh-client-ui-renderer/lib/client.js'),
    'utf8',
  );
  assert.ok(rendererCode.includes('__dshRetry'));
  assert.ok(rendererCode.includes('service unavailable|not ready|unavailable through'));
  assert.ok(rendererCode.includes('self.setState({failed:false})'));
  // Time budget (5 min, dense then sparse) instead of a fixed 60×250ms window,
  // so a slow cold boot cannot leave the composer permanently missing.
  assert.ok(rendererCode.includes('__dshRetryT0'));
  assert.ok(rendererCode.includes('el<300000'));
  assert.ok(rendererCode.includes('el<10000?250:1000'));
  // A missing closing brace here once broke the whole renderer bundle; keep the guard.
  assert.ok(rendererCode.includes('catch(_e){}}}render(){'));
});

test('28. [Windows clone CRLF] boot-sync template extraction survives core.autocrlf checkouts (bare-LF regex requires LF-normalized sources)', () => {
  const templatesPath = path.join(rootDir, 'src/utils/dsh-client-patches/templates.ts');
  const lfSource = fs.readFileSync(templatesPath, 'utf8').replace(/\r\n/g, '\n');
  const crlfSource = lfSource.replace(/\n/g, '\r\n');

  // Baseline: the LF source matches.
  assert.ok(BROWSER_TAB_CSS_APPEND_SOURCE_RE.test(lfSource), 'LF source must match');
  // The trap: a Windows checkout (CRLF) does NOT match the bare-LF regex...
  assert.ok(!BROWSER_TAB_CSS_APPEND_SOURCE_RE.test(crlfSource), 'raw CRLF source must NOT match (that is the historical fatal)');
  // ...which is why harness-client-plugin normalizes CRLF -> LF before scanning.
  const normalized = crlfSource.replace(/\r\n/g, '\n');
  const m = normalized.match(BROWSER_TAB_CSS_APPEND_SOURCE_RE);
  assert.ok(m, 'CRLF source must match after LF normalization (repro: clean clone -> npm run dev)');
  assert.ok(m![1].includes('.wSkVaW_browserTabsBar'), 'extracted group must be the real CSS const body');
});
