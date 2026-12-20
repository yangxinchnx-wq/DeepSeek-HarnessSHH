# AGENTS.md — AI 协作导航

本仓库做过模块化拆分：**入口文件只做编排，具体实现分别在子目录模块里**。改代码前先看本文件，不要只读入口就假设实现都在里面。

## 快速命令

| 场景 | 命令 |
|---|---|
| Web 服务（Express :3000 + dsh web :3080） | `npm run dev` |
| Electron 桌面外壳 | `npm run desktop` |
| NSIS 安装包 | `npm run desktop:build` |
| 源码监听 + 桌面窗口热重载 | `npm run dev:watch` |
| 本地插件启停 | `npm run plugins -- list`、`npm run plugins -- enable <id>`、`npm run plugins -- disable <id>` |
| 类型检查 | `npx tsc --noEmit`（等同 `npm run build`） |
| 测试 | `npm test` |
| 只跑一次 boot sync | `npx tsx scripts/dev-sync.ts` |
| Electron 模块语法检查 | 对 `electron/main.mjs` 与 `electron/lib/*.mjs` 逐个 `node --check` |

## Electron 外壳：`electron/main.mjs` + `electron/lib/`

[electron/main.mjs](electron/main.mjs)（约 90 行）只负责：应用启动策略、注册 IPC 桥、`mainWindow` / `bootFailed` 状态、`waitForServerAndShow()`、单实例锁与 `app` 生命周期。具体实现全部在 `electron/lib/`：

| 模块 | 职责 | 关键契约 |
|---|---|---|
| `lib/config.mjs` | 端口/URL、启动超时、`OVERLAY_HEIGHT=48`、图标与 preload 路径、`ELECTRON_DIR` | 改端口或标题栏高度只改这里；`OVERLAY_HEIGHT` 必须与插件 CSS 的 `--dsh-app-tabbar-height` 保持同步 |
| `lib/app-policies.mjs` | 启动期策略：`DSH_DISABLE_GPU=1` 回退软件渲染；开发模式禁用 HTTP 缓存；默认禁用 `CalculateNativeWinOcclusion`（`DSH_KEEP_WIN_OCCLUSION=1` 可恢复） | `applyAppPolicies(app)` 必须在 `app.whenReady()` 之前调用 |
| `lib/server-process.mjs` | 解析 `server.ts` 根目录、拉起 `tsx` 服务、系统 Node 缺失时回退 `ELECTRON_RUN_AS_NODE=1`、`taskkill /T /F` 回收进程树、保留日志尾巴 | 子进程与日志尾巴状态封装在本模块内；回退后就绪重试通过 `spawnServer({ onFallbackReady })` 注入，不要在这里 import 窗口/主题模块 |
| `lib/server-readiness.mjs` | 纯 Node 就绪探测：HTTP :3000 返回真实 HTML 应用壳，TCP :3080 可连接 | 不依赖 Electron，可单独测试；不要退回“端口连着就算就绪” |
| `lib/theme-overlay.mjs` | Windows 原生窗口按钮透明叠加层、主题取色、`SHELL_THEME_OBSERVER_JS`、`dsh-shell:theme` IPC、系统主题切换刷新 | 每次 `setTitleBarOverlay` 必须带 `height: OVERLAY_HEIGHT`（漏传会回落到 32px 导致按钮错位）；`reapplyOverlay` 只处理默认主题 |
| `lib/window-drag.mjs` | 手动窗口拖拽（rAF 节流）、双击最大化、20s 防丢 `mouseup` 保护、`SHELL_DRAG_HOOK_JS`、拖拽/最大化 IPC | 拖拽状态封装在本模块内；页面侧通过 `preload.cjs` 暴露的 `window.dshDesktopShell` 上报 |
| `lib/window.mjs` | 创建 `BrowserWindow`（无边框标题栏、preload、DevTools 快捷键、外链交系统浏览器）、`did-finish-load` 注入两段页面脚本、`closed` 回调 | 页面注入脚本来自 `theme-overlay.mjs` / `window-drag.mjs`；`preload` 必须指向 `electron/preload.cjs` |
| `lib/dev-reload.mjs` | 开发期 `127.0.0.1:47821` 的 `POST /reload`：清缓存后 `reloadIgnoringCache()` | 仅 `!app.isPackaged` 时监听；`scripts/dev-watch.mjs` 负责 POST |
| `lib/updater.mjs` | 桌面自动更新桥：electron-updater → 上游 `window.dshDesktop` carrier（protocolVersion 1 + `updates` 方法面：subscribe/status/open + channels.set/unlockNightly），presentation 状态机 idle/checking/available/downloading/ready/error | feed 未配置或缺 electron-updater 时自动降级为不暴露桥（页面静默隐藏更新 UI）；feed URL 取 `DSH_UPDATE_FEED_URL` env > `userData/dsh-updater.json` > electron-builder `publish.url`；**绝不能指向官方 feed**（会换回官方壳丢全部定制）；stable 通道目录 = latest.yml 所在目录，develop/nightly 为其兄弟目录 |

通信链路：`electron/preload.cjs` 暴露 `window.dshDesktopShell`（`reportTheme` / `startWindowDrag` / `dragMove` / `dragEnd` / `toggleMaximize`），对应主进程 IPC 通道 `dsh-shell:theme`、`dsh-shell:drag-start`、`dsh-shell:drag-move`、`dsh-shell:drag-end`、`dsh-shell:toggle-maximize`。改通道名需同步 `preload.cjs`、页面钩子与 `glue.js`。另在更新能力可用时暴露 `window.dshDesktop`（上游 carrier 协议，`protocolVersion: 1` + `updates` 桥，IPC 通道 `dsh-desktop:update-*` / `dsh-desktop:channel-*`；capability 探测是 preload 里的同步 `sendSync`，必须在窗口创建前注册 handle）。

打包：`electron-builder.yml` 的 `files` 必须列出所有 asar 内文件——当前为 `electron/main.mjs`、`electron/lib/**/*`、`electron/preload.cjs`、`package.json`。**在 `electron/lib/` 新增模块无需再改清单，但若新增其他目录必须补进去。** 服务端源码通过 `extraResources` 放到 `resources/server`，`resolveServerRoot()` 按候选路径中是否存在 `server.ts` + `node_modules/tsx/dist/cli.mjs` 判定有效根。

## 本地插件：`plugins/<id>/` + `src/utils/local-plugins.ts`

- 每个插件一个目录，`plugin.json` 字段：`id`（须与目录名一致）、`name`、`description`、`enabled`（缺省 true）、`order`（升序，缺省 100）、`server`（相对入口，缺省探测 `server.ts`，空串表示无）、`client`（缺省探测 `client.js`，空串表示无）。
- **客户端片段** `client.js`：不是独立 ES 模块，会被 `buildHarnessClientPlugin` 直接拼进组装后的 `vendor/dsh-harness-community/glue.js`（占位符 `/*__LOCAL_PLUGIN_FRAGMENTS__*/`），调用内核提供的 `registerHarnessFeature({...})`；不要写顶层 `import/export`，顺序由 `order` 决定。
- **服务端插件** `server.ts`：默认导出 `(ctx) => instance`（或 `createServerPlugin`）。`ctx` 提供 `services` / `getService` / `rewriteProfilePatch` / `restartDshWeb` / `forwardConnectorIngest` / `log` 等；`instance` 可返回 `services`、`handleRequest`（代理转发前拦截 HTTP）、`onBootSync`、`start`、`mcpServers`。由 `server.ts` 的 `loadEnabledServerPlugins()` 按 `order` 加载，单插件失败只告警跳过。
- 停用：`npm run plugins -- disable <id>`（改写 `enabled: false`）或删除目录；重启服务 / 下次 boot sync 后服务端与客户端片段一起摘除。

| 插件 | 功能 | 入口 |
|---|---|---|
| `theme` | Luminex 主题、浅色 tooltip、stock 主题桥接；库模块在 `plugins/theme/lib/`（`luminex-theme.ts`、`design-tokens.ts`） | `client.js` |
| `tabs-bar` | 浏览器式会话标签栏与侧栏 1:1 同步 | `client.js` |
| `provider-picker` | Cherry 风格模型提供商选择器 | `client.js` |
| `brand-policy` | 隐藏官方品牌（默认停用） | `client.js` |
| `group-hub` | 协同群组 / Superagent Hub、`/api/superagent-groups`、`/api/superagent-connectors`、多 Agent 接力 | `server.ts` + `client.js` |
| `nav-sidebar-toggle` | 左导航右栏开关（已由上游取代，默认停用） | `client.js` |
| `exec-host-ssh` | SSH 执行主机入口、`/api/dsh-exec-host/ssh-hosts` | `server.ts` + `client.js` |
| `dev-views` | 启动时重新打开上游 developerTools 开关 | `client.js` |
| `anthropic-gateway` | :3082 Anthropic `/v1/messages` 兜底网关 | `server.ts`（`client` 显式为空） |
| `mcp-desktop` | 本地 MCP 桌面配置存储与 `/api/mcp-settings` | `server.ts`（`client` 显式为空） |

> 清单缺省 `server`/`client` 字段时会自动探测 `server.ts` / `client.js`；只有显式写空串才表示禁用该入口（如 `anthropic-gateway`、`mcp-desktop` 的 `client`）。`brand-policy`、`nav-sidebar-toggle` 默认 `enabled: false`。

## 上游同步与客户端补丁

- 入口 `src/utils/dsh-upstream-sync.ts`：顶部 **no-op write guard**（包装 `fs.writeFileSync/copyFileSync/cpSync`，内容相同就跳过）用于避免重复启动触发 dsh HMR 抖动，**不要移除**；`applyDshUpstreamSync()` 按固定顺序调用各节补丁。
- 各节实现：`src/utils/dsh-upstream-sync/*.ts`（`web-search-split`、`session-stats-pills`、`theme-picker-presets`、`mcp-manager`、`desktop-update-channels`、`prompt-retry`、`open-in-app-menu`、`paste-plain-shortcut`、`subagent-catalog`、`inspector-snapshot`、`superagent-bundle`、`stale-combo-fallback`、`purge-community-bundle`、`client-runtime-resilience`、`templates`、`context`、`harness-client-plugin`）。补丁必须幂等，且被 `src/utils/dsh-upstream-sync.test.ts` 覆盖。
- 入口 `src/utils/dsh-client-patches.ts`：按上游 bundle 拆成 `src/utils/dsh-client-patches/*.ts`（`infra`、`shared`、`templates`、`sidebar`、`theme`、`conversation`、`workspace`、`agent-preset`、`schedule`、`session-panel`、`renderer`）。
- **文本抽取约定**：`buildHarnessClientPlugin()` 会按文本读取 `dsh-client-patches.ts` + `dsh-client-patches/` 全部 `.ts`，抽取 `BROWSER_TASK_TABS_COMPONENT`、`workspaceGroupsSectionCode`、`SCHEDULE_GROUP_HUB_COMPONENT`、`groupRoomNativeBarCode` 模板，并用正则定位 `BROWSER_TAB_CSS_APPEND`（锚点匹配 `(?:export )?const BROWSER_TASK_TABS_COMPONENT`）。重命名/移动这些模板或改动锚点必须同步 `harness-client-plugin.ts` 与测试。
- Luminex 主题库已从 `src/utils/` 迁到 `plugins/theme/lib/`；`dsh-client-patches/theme.ts`、`dsh-upstream-sync/harness-client-plugin.ts` 等引用方通过 `../../../plugins/theme/lib/luminex-theme.ts` 导入。

## 服务端与缓存指纹（`server.ts`）

- `server.ts` 是 Express 宿主：加载本地服务端插件、代理 dsh web、处理慢代理日志、群组/MCP 等 API。
- `bootSyncInputHash()` 计算 boot sync 输入指纹，跳过无变化的重复同步。已纳入：`dsh-upstream-sync.ts`、`dsh-client-patches.ts`、`plugins/theme/lib/luminex-theme.ts`、`server.ts`、`package.json`，以及递归目录 `plugins/`、`src/utils/dsh-client-patches/`、`src/utils/dsh-upstream-sync/`、`vendor/dsh-harness-community/`、`vendor/dsh-superagent/`、`src/utils/upstream-sync-assets/`。**新增 boot 时输入目录时，必须把它加进 `bootSyncInputHash()` 的 roots（否则改动不会被同步）。**
- 源码监听目录见 `scripts/dev-watch.mjs` 的 `WATCH_DIRS`；新增顶层输入目录也要加进去。

## 改动后的维护清单

1. 移动/新增模块后，更新所有 import 方与 `README.md` 的 Layout 表；本文件模块地图若失效一并更新。
2. Electron 侧新增 asar 文件需更新 `electron-builder.yml` 的 `files`；改注入脚本或 IPC 需同步 `electron/preload.cjs` 与页面侧调用。
3. 新增 boot 输入目录需更新 `server.ts` 的 `bootSyncInputHash()` roots 与 `scripts/dev-watch.mjs` 的 `WATCH_DIRS`。
4. 新增测试需加入 `package.json` 的 `test` 脚本。
5. 验证基线：`npx tsc --noEmit` 通过；`npm test` 当前 54/54 通过；`npx tsx scripts/dev-sync.ts` 应输出 8 个 `already-applied` 且不产生额外文件变更。
6. 历史诊断文档已清理（2026-12-20）；如遇行为疑问以当前入口 import 与源码为准，不要按旧文档行号查找。
