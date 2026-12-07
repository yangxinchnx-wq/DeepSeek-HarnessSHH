# 「内置插件」点击→内容显示 链路分析与延迟根因候选

调查日期:2026-11-24 · 仓库:D:\D\deepseek-harness-2026-11-14-21-23-03 · commit e6864c4(对比基线 353435e)
方法:纯只读(源码 + git diff + 对运行中实例 127.0.0.1:3000/3080 的只读 GET 计时)。
注:任务指定的 .zwork/notes/ 为运行态保留目录不可写,本文件按同等语义落在 notes/plugin-delay-code.md。

---

## 1. 结论摘要

- **"内置插件"面板的点击→内容链路里没有每次点击触发的昂贵操作**:没有上游同步、没有 bundle 重新打补丁、没有大文件同步读、没有对 api.deepseek.com 的请求。数据路径是"启动期全量加载 + 点击时一次内存态 RPC"(实测毫秒级)。
- **延迟更可能是渲染/架构特性**:Electron 壳禁用了硬件加速(软件渲染),设置对话框带全屏 backdrop-filter 遮罩;客户端常驻 5+ 个轮询循环和 3 个全文档 MutationObserver。
- **e6864c4 不是引入该延迟的回归**:git diff 显示该提交没有改动面板路径上的任何文件(dsh-upstream-sync.ts 主文件未动、插件管理/设置模块未动);它只是新增了第 3 个全文档 MutationObserver(文件夹拖拽扫描),对渲染器负载是边际加重。

整体置信:高置信(链路与负向排除为一手代码+实测;延迟的单一确定性根因需运行时 Performance 观测才能定谳)。

---

## 2. 「内置插件」是什么

- 词条 `内置插件` 定义于官方包 dsh-client-ui-settings-plugins(client.js 第 2 行,zh 段:`nav:\`内置插件\``,title 同)。
- 它注册为设置分节:`ctx.slots.inject('settings.section', () => ctx.slots.register({name:'settings.section', id:'plugins', order:15, label:()=>t('nav'), ...}, PluginsSettingsSection))`。
- 设置壳(对话框,VOzbGW_* 样式)在 dsh-client-ui-settings-general/client.js(90KB);侧栏 rail 点击 → `createSettingsShellStore().openSection(id)` → activeId='plugins' → 挂载 PluginsSettingsSection。
- 分节内容 = `settings.plugins.tab` slot 的子项。全仓库扫描 client.js:唯一注册者是 dsh-client-ui-settings-plugin-inventory(id 'all', order 10, PluginInventorySettingsTab)。**本部署中该页与 MCP 管理器无关**(见 §6)。
- 用户术语辨析:另有「设置 → 插件」导航面板(PANEL_ID='plugins',dsh-client-ui-plugin-manager,含 tab `已安装/内置插件配置/实验性插件`),以及插件市场(dsh-plugin-market)。"内置插件"字面入口是上述设置分节。

## 3. 点击后的完整链路(逐步)

1. **点击**:设置壳渲染 PluginsSettingsSection(dsh-client-ui-settings-plugins/client.js:tabs 来自 `ctx.slots.entries('settings.plugins.tab')`,已访问过的 tab 才挂载)。
2. **挂载 tab**:PluginInventorySettingsTab 挂载即 `Promise.resolve().then(()=>list())`;`list = ctx.remote.pluginInventory.list()`(dsh-client-ui-settings-plugin-inventory/client.js,NS='settings.pluginInventory')。加载中显示骨架卡(`state.status==='loading'`),另有 `clientSync.syncing`(=`ctx.modules.entries.state`)横幅「正在同步本页面的插件…」,但**内容渲染不等待 clientSync**。
3. **RPC**:经 /api/remote.mux(3000 代理 upgrade/转发)到 dsh 宿主(3080)的 PluginInventoryGateway.list(dsh-host-plugin-inventory/lib/index.js)。
4. **宿主处理** `readPluginInventory(ctx)`:
   - 遍历 `ctx.loader.entries()`(内存态,不读盘);对 `fiberPhase==='failed'` 的条目 `await fiber.await()` 取诊断;
   - `agentPresets.compositionInventory()`(dsh-agent-preset-registry/lib/index.js,内存态 definitions + diagnostic;若 audit.pending>0 会 `await loader.await()`);
   - `managementAvailable` 仅检查 pluginManager 服务是否注册。
5. **渲染**:snapshot 就绪 → 渲染「会话插件/全局插件」卡片组。**点击期间前端不发起 /plugins/ 资源请求**——所有 client 模块在启动期已加载(见 §4)。

## 4. 资源加载架构(启动期,一次性)

- dsh-client-modules 宿主启动时把 **88 个 client 包(合计 9.18MB)组合成 bootstrap/application 两个 combo 批次**(`buildBatch(phase, records...)`,node_modules/@deepseek-ai/dsh-client-modules/lib/index.js:427-460 buildCombo/buildBatch)。客户端 EntrySync 用**串行队列**按批次 import(客户端 lib/client.js:`queue=Promise.resolve()`,reconcile 逐项 replace)。
- combo URL 形如 `/plugins/??id1/client.js,id2/client.js&rev=...`,rev 来自文件的 mtime/ctime/size(captureArtifactBaseline,index.js:867-880)。
- **dsh-upstream-sync.ts §11 给 dsh-client-modules 注入了"过期 rev fallback combo"补丁**(src/utils/dsh-upstream-sync.ts:1474-1507;落地于 dsh-client-modules/lib/index.js:1104-1120):请求 miss 时用内存中的 `record.bundle` 现场拼 combo,不读盘;**该 fallback 响应不写入 this.responses 缓存**(每次重拼字符串,实测代价毫秒级)。
- 实测(只读 GET,2026-11-24):
  - 3080 直连 `/plugins/??@deepseek-ai/dsh-client-ui-plugin-manager/client.js&rev=test` → 200,3.6ms,357KB;settings-plugin-inventory 17ms/42KB;
  - 3000 代理同 URL → 200,6.1ms;
  - `.map` 请求 → 37.6ms/584KB(fallback 里 readFileSync+JSON.parse 每次 map 请求执行、无缓存,index.js:329-346 —— 但浏览器只在 DevTools 打开时才取 map);
  - 3000 代理给 /plugins/* 与 HTML 强制 `cache-control: no-store`(server.ts:644-649),而 3080 直连是 `public, max-age=31536000, immutable` → **整页刷新会重下 9.18MB,但单击不会**。

## 5. 各文件在链路中的角色(与点击时机)

| 文件 | 角色 | 执行时机 |
|---|---|---|
| server.ts | Express(3000)宿主/反向代理(WS upgrade、/plugins 与 HTML no-store @ server.ts:644-649)、Anthropic 网关(3082)、启动时 ensureEnvironmentAndWorkspaces | 启动一次;之后纯转发 |
| src/utils/dsh-upstream-sync.ts | 启动期上游同步+补丁层:settings 拆分、SDK 团队模式、MCP Manager Core(asset 落地,639-707)、过期 combo fallback(§11:1474-1507)、purge 集成(§12) | 启动一次(applyDshUpstreamSync) |
| src/utils/dsh-upstream-sync.ts:2247 buildHarnessClientPlugin | 读 dsh-client-patches.ts(242KB)+ssh/client-ui.ts+glue.js+3 个官方 bundle,evalTemplate/new Function 物化块,vm.Script 语法门禁,**无条件 rmSync+cpSync+writeFileSync 重建 node_modules/dsh-harness-community/client.js**(2328) | 每次启动重建 → client.js mtime 变 → rev 变 → 客户端 EntrySync 需按新 rev 重新 reconcile |
| src/utils/dsh-client-patches.ts | UI 块的唯一事实源(标签栏/群组/hub/拖拽 CSS),由 buildHarnessClientPlugin 在启动期物化进 client.js | 启动期 |
| src/utils/dsh-ui-patcher.ts | 对 node_modules 里 dsh-client-ui-brand-official/workspace/agent-preset/conversation 的**一次性字符串补丁**(DSH_*_PATCHED 幂等标记) | 启动期,已打过则跳过 |
| vendor/dsh-harness-community/glue.js | 客户端插件本体(装配后 565KB,boot 期随模块批次加载执行):门户 portal(100ms 轮询+全文档 MutationObserver glue.js:569/580)、标签激活轮询 400ms、导航按钮 350ms 轮询(1342)、40/50ms 解析轮询(423/908)、文件夹拖拽全文档 MutationObserver(1747,e6864c4 新增;1861 挂载)、Luminex 主题 | 常驻(永不停止) |

## 6. 负向排除(重点核查过、不在路径上)

- **MCP 管理器不在该页面路径**:本部署 `node_modules/@deepseek-ai/dsh-mcp-manager/lib/` 只有 index.js(23.8KB,= upstream-sync-assets 资产副本)+ typert.host/remote-client,**没有 client.js** —— 即 asset 落地的宿主服务(mcpManager watch/restart/probe),无设置页 tab 可注册;`settings.plugins.tab` 唯一 occupant 是 plugin-inventory(§2)。glue.js/装配后的 dsh-harness-community/client.js 中 0 处 `settings.plugins.tab|settings.section|mcpManager`。
- **上游同步/补丁/装配均不在点击时执行**:server.ts 只在启动时调 applyDshUpstreamSync + applyDshClientPatches。
- **api.deepseek.com**:仅 dsh-llm-deepseek 的模型目录周期刷新(node_modules/@deepseek-ai/dsh-llm-deepseek/lib/index.js:2668 成功日志、2717-2727 schedule/refresh、LISTING_TIMEOUT),异步后台;当前实例日志 2 次、旧 desktop-shell.log 8 次,与本页面无调用关系。
- **插件管理面板(nav「插件」)的 listBundles** 每次调用同步读 installAnchor+逐 bundle manifest(dsh-plugin-manager/lib/index.js:2196-2270 readBundles)——属另一面板,且规模(数十个 package.json)通常 <100ms;若用户入口实为该面板,此项升级为主要嫌疑。

## 7. e6864c4 vs 353435e 回归判定

- `git show --stat e6864c4`:9 个文件 = browser-tabs-logic(.ts/.test) +89/55、dsh-client-patches.ts +268、dsh-upstream-sync.**test**.ts +34(主文件未动)、luminex-theme +5/8、superagent-group-hub.ts +62/27、glue.js +663(-106)。
- diff 内容:文件夹纵向拖拽(glue.js mountSidebarFolderDrag:全文档 MutationObserver→rAF→querySelectorAll('.bhn1Oq_listArea')→bindListArea,仅绑定侧栏列表;设置页无该元素)、导航侧栏开关按钮、房间删除逻辑、配套 CSS。**无一触及 内置插件/设置/插件管理/combo/上游同步 的数据路径。**
- 结论:**该延迟是既有架构特性**(软件渲染 + 全屏 blur 遮罩 + 常驻轮询/observer + 启动期 9.18MB 全量模块图);e6864c4 新增的第 3 个全文档 MutationObserver(glue.js:1747)对渲染器是边际加重,不构成该面板的回归。

## 8. 根因候选(按可能性排序)与验证观测

1. **软件渲染 × 全屏 backdrop-filter 的合成/Paint 延迟**(架构)。
   证据:electron/main.mjs:18 `app.disableHardwareAcceleration()`(注释:GPU 进程崩溃规避);设置遮罩 `.VOzbGW_mask{backdrop-filter:var(--dsw-mask-blur)}`(dsh-client-ui-settings-general/client.js)。
   观测:DevTools Performance 录一次点击——若主因是 Rasterize/Paint 长帧而非 Script;旁证法:临时注释 disableHardwareAcceleration 或注入 CSS 去掉遮罩 backdrop-filter 后对比;chrome://gpu 应显示 Software。
2. **渲染器主线程竞争:常驻轮询+全文档 MutationObserver**(架构,e6864c4 边际加重)。
   证据:glue.js:423(40ms)/580(100ms)/908(50ms)/1342(350ms)轮询;569/1747 全文档 observer;portal 重挂载逻辑。
   观测:Performance 面板看点击后 rAF/querySelectorAll 任务密度;localStorage 设 `dsh_harness_flags={"theme":false,"hub":false}` 并屏蔽 mountSidebarFolderDrag(glue.js:1861)后复测。
3. **启动窗口竞态:EntrySync 串行导入未完成/rev 变化导致的 reconcile**。
   证据:9.18MB 两批次 combo(§4);server.ts:648 no-store 使刷新全量重下;dsh-upstream-sync.ts:2328 每次启动重写 client.js → mtime/rev 变化;客户端 lib/client.js reconcile 串行队列 + `publish({syncing:true})`。
   观测:慢发生时在 Console 查 `globalThis.__dshSvcInfo` 与 modules.entries.state(是否 syncing=true、failures),Network 面板看是否仍有 pending 的 /plugins/ combo;对照实验:启动后静置 30s 再点击。
4. **宿主侧 RPC 停滞:pluginInventory.list 等待 failed fiber / loader.await()**。
   证据:dsh-host-plugin-inventory/lib/index.js(failed→`await fiber.await()`);dsh-agent-preset-registry/lib/index.js diagnostic→`await this.owner.loader.await()`;本环境确有失败插件信号(purge ESM 告警、agent-loop/system-prompt 版本不一致)。
   观测:慢时在 Network→WS(mux)帧里量 pluginInventory.list 往返耗时;若 >1s,对 3080 进程采样(如 Process Explorer)看事件循环阻塞。
5. **api.deepseek.com 模型目录周期刷新**(后台异步,基本可排除)。
   证据:dsh-llm-deepseek/lib/index.js:2668/2717-2727;实例日志。观测:把延迟发生时刻与日志 "model listing" 行做时间相关;若相关再查网络(代理/防火墙)延迟。
6. **若用户入口实为「设置→插件」管理面板(而非「内置插件」分节)**:listBundles 每次打开同步读盘(dsh-plugin-manager/lib/index.js:2196+)。观测:确认点击的 nav 词条文案;打开面板时抓宿主 CPU。

## 9. 建议下一步

- 用一次 Performance 录制(点击→内容出现)区分候选 1/2/3:Rasterize 主导→1;rAF 任务风暴→2;RPC/combo pending→3/4。
- 长期修复方向(供参考,不在本次范围):遮罩去 blur/降模糊半径、轮询改事件订阅、harness client.js 内容 hash 作 rev(避免每次启动 rev 漂移)、/plugins 代理恢复 immutable 缓存。
