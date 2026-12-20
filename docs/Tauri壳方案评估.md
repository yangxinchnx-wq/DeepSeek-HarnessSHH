# Tauri 壳方案评估（并存双壳）

> 目标：在保留现有 Electron 壳的前提下，新增一个「常规 Tauri + 系统 WebView2」的轻量壳，
> 作为可选桌面外壳。本文只做评估，不改代码。

## 一、结论先行

**可行，但“天然轻快”的收益主要在体积和内存，真正的工作量集中在三块硬骨头：服务拉起、更新桥对齐、同步 capability 探测。**

- 推荐路径：**先做 PoC（只跑通“拉起服务 + 加载 UI”），验证 WebView2 与 dsh UI 的兼容性；再决定是否投入更新桥对齐。**
- 并存方式：Tauri 作为可选壳，新增 `npm run desktop:tauri` / `desktop:tauri:build`，Electron 保持不动。
- 净收益预估：安装包从 ~200MB（含 Electron runtime）降到 ~60–80MB（Rust 壳 + Node sidecar + server 树）；常驻内存显著下降（WebView2 进程可与系统 Edge 共享）。
- 最大风险：**server 依赖原生模块（node-pty / koffi），sidecar Node 的 ABI 必须与它们匹配**；以及 **dsh web 的更新 UI 靠一个“同步探测”的 carrier 协议，Tauri 没有同步 IPC**。两者都有可行解法，见 §4。

### 澄清：“官方双壳”是记错了（2026-12-20 查证）

- **官方 deepseek-harness（`deepseek-ai/deepseek-harness`）只有 Electron 一套壳。** `apps/desktop` 的 README 原文：“The desktop application is an Electron shell around the complete dsh Web application”；`apps/desktop/src-tauri` 在官方仓库是 404；`apps/` 下只有 `cli`、`desktop`、`desktop-host`、`desktop-publisher`、`web` 等，没有任何 Rust/Tauri 工程。发布产物是 electron-builder 打的 NSIS EXE / MSI（Windows x64）、DMG / ZIP（macOS arm64），未签名、无 updater。
- **“双”的可能来源一：官方壳内部是双进程。** Electron 主进程 + 一个 `RunAsNode` 子进程（内置 Node 跑 dsh core 与 desktop profile），两者通过 `dsh-app://` 自定义协议和分帧字节管道通信，Node IPC 只传生命周期。看着像“两层”，但都是 Electron/Node 体系，不是 Electron + Tauri。
- **“双”的可能来源二：社区 dsh-tauri 项目。** 那才是字面意义的“Tauri + Electron 双壳”——但它是社区项目（MIT），不是官方。而且它的做法与本方案**正好相反**：Rust/Tauri 2 只做命令与 ACL，**窗口和界面仍由安装包内置的 Electron 44 / Chromium 运行时渲染**（`tauri-runtime-electron`），明确“界面不依赖系统 WebView”“不需要 WebView2”。安装包 113MB 起（Bundle 版 227MB+），并不轻。

**对本方案的影响**：我们要做的“常规 Tauri + 系统 WebView2”是官方和社区都没走过的路线——收益（真正的轻）更大，但 WebView2 兼容性风险得自己扛，没有现成先例可抄。社区 dsh-tauri 选择内置 Electron 渲染，恰恰是为了规避这个风险。

## 二、本机环境实测（2026-12-19）

| 项 | 实测 | 对 Tauri 路线的意义 |
|---|---|---|
| Rust / Cargo | `rustc 1.99.0` / `cargo 1.99.0` | 满足 Tauri 2.x（要求 ≥1.77），编译无障碍 |
| sccache | `0.20.1`（全局 rustc-wrapper） | 反复 check / 切分支有缓存，降低迭代成本 |
| Node | `v22.23.4` | ⚠️ README 写“需 ≥24.9”，但本机 22 也能跑 `tsx server.ts`；sidecar 版本要单独定，见 §4.1 |
| WebView2 Runtime | `159.0.4402.55`（Edge 完整版带来） | 已装，PoC 可直接跑；版本比 Electron 45 的 Chromium 更新，兼容性通常更好 |
| 内存 | 16GB 板载，`-j4` 为安全并发 | Rust 首次编译较久，用 `-j4` 避免 rustc 崩溃 |

> 附带发现：`README.md` 仍写 dsh `0.2.3-alpha.4`，而 `package.json` 已是 `0.3.0-rc.4`——文档与依赖不同步，迁移时以 `package.json` 为准。

## 三、现状盘点：Electron 壳到底做了什么

入口 `electron/main.mjs`（93 行）只做编排，8 个模块在 `electron/lib/`：

| 模块 | 职责 | Tauri 里怎么办 |
|---|---|---|
| `config.mjs` | 端口/URL、90s 就绪超时、`OVERLAY_HEIGHT=48`、图标、preload 路径 | `tauri.conf.json` + Rust 常量；`OVERLAY_HEIGHT` 随标题栏方案一起取舍 |
| `app-policies.mjs` | `DSH_DISABLE_GPU` 回退、禁 HTTP 缓存、禁 `CalculateNativeWinOcclusion` | WebView2 的 GPU/缓存策略不同，需重写；窗口遮挡优化由 WebView2 自己管 |
| `server-process.mjs` | 拉 `tsx server.ts`、系统 Node 缺失回退 `ELECTRON_RUN_AS_NODE`、`taskkill /T /F` 回收进程树、日志尾巴 | **硬骨头 ①**：Tauri 无内置 Node runtime，须改 sidecar / 自带 Node；进程树回收逻辑可照搬 |
| `server-readiness.mjs` | HTTP :3000 返回真实 HTML + TCP :3080 可连才可就绪 | 纯逻辑，Rust 里用 `reqwest`/`TcpStream` 或交给 sidecar 探测，可完整保留语义 |
| `theme-overlay.mjs` | Windows 原生窗口按钮透明叠加层、主题取色、跟随系统主题刷新 | **若用系统标题栏则整块删除**；若继续无边框则需另做（见 §5） |
| `window-drag.mjs` | 无边框手动拖拽（rAF 节流）、双击最大化、20s 防丢 mouseup | 同上；系统标题栏下整块删除，改由 WebView2 原生拖拽 |
| `window.mjs` | `BrowserWindow` 创建、DevTools 快捷键、外链交系统浏览器、注入两段页面脚本 | `tauri::WebviewWindow` + `data-tauri-drag-region`；外链用 `opener` 插件；注入脚本改为 `initializationScript` |
| `updater.mjs` | `window.dshDesktop` carrier（protocolVersion 1）+ electron-updater + 通道切换 | **硬骨头 ②**：Tauri 无 electron-updater，须重做 feed/签名 + 重实现 carrier |
| `dev-reload.mjs` | dev 期 loopback `POST /reload` 热重载 | Tauri 有原生 devtools；前端是远程 dsh web，不经过本壳打包，此块可弱化 |
| `preload.cjs` | 暴露 `window.dshDesktopShell` 与 `window.dshDesktop` | **硬骨头 ③**：Tauri 无同步 IPC，capability 探测需改注入方式 |

## 四、三块硬骨头（决定成败）

### 4.1 服务拉起：Node runtime 与原生模块 ABI

Electron 能 `spawn('node.exe')`，失败还能 `ELECTRON_RUN_AS_NODE=1` 拿内置 Node 兜底。**Tauri 进程是 Rust，没有内置 Node。** 三条路：

| 方案 | 做法 | 评价 |
|---|---|---|
| A. 依赖系统 Node | 沿用 `spawn('node')`，要求用户装 Node | 最省事，但丢失“开箱即用”；ABI 天然匹配原生模块 |
| B. sidecar 自带 Node | `externalBin` 打包 `node.exe`，用 tauri 的 sidecar 启动 | 开箱即用；⚠️ 自带 Node 版本须与 node-pty/koffi 的编译 ABI 一致，否则原生模块加载失败，需为该版本重编 |
| C. server 单文件化 | 用 `pkg`/`nexe`/`bun --compile` 把 server 编成独立 exe | 理想但原生模块与动态 require 常出问题，风险最高 |

**推荐 A→B 渐进**：PoC 用 A（本机已有 Node 22），验证通过后为 sidecar 固定一个 Node 版本并配套重编原生模块走 B。进程树回收照搬 `taskkill /pid <pid> /T /F`（Tauri 的 `Child::kill()` 在 Windows 上同样杀不干净子进程）。

### 4.2 更新桥：carrier 协议 + feed 重做

`updater.mjs` 实现了上游 `window.dshDesktop`（protocolVersion 1）：
- `updates`: `subscribe(cb)` / `status()` / `open()`（idle→check，available→download，ready→install）
- `updates.channels`: `subscribe` / `get` / `set` / `unlockNightly`（stable/develop/nightly）
- 状态机 phase：`idle|checking|available|downloading|verifying|installing|ready|error`
- feed：`latest.yml` + NSIS 安装包（electron-updater 的 generic provider），稳定/开发/夜间三通道

Tauri 侧没有 electron-updater，需二选一：

- **省事路线（PoC 推荐）**：**不暴露更新桥**（capability 返回 false），dsh web 会自动静默隐藏更新 UI。Tauri 壳通过自己的机制更新（`tauri-plugin-updater` 或手动换包）。代价：设置页没有“当前版本/更新通道”行。
- **完整路线**：用 `tauri-plugin-updater`（自带签名校验，feed 是 Tauri 自己的 JSON 格式，不再用 `latest.yml`），在 Rust 侧重实现上述 carrier 状态机与通道读写，通过 invoke 暴露给页面。工作量约 2–3 人天，是整件事里最琐碎的部分。

> 注意：官方 feed 绝不能直接用——它下发的是官方原版 Electron 壳，会覆盖本 fork 的定制。这条对 Tauri 壳同样成立。

### 4.3 同步 capability 探测：Tauri 无同步 IPC

`preload.cjs` 用 `ipcRenderer.sendSync('dsh-desktop:update-capability')` **同步**判断能力——因为 dsh web 在模块求值期就检查 `globalThis.dshDesktop`，晚一步 UI 就按“无宿主”渲染。

Tauri 的 `invoke()` 全是异步 Promise，无法在页面求值期同步返回。解法：

- 用 `initializationScript` 在文档加载前注入一个**静态壳对象**：把 capability 在启动期就确定好（编译期常量或 Rust 启动后写进注入脚本），`protocolVersion: 1` 直接写死在对象里。
- `subscribe/status/open/channels.*` 这些方法体内部再调用异步 `invoke()`——方法调用发生在用户交互时，异步没问题。
- 这样“同步探测对象是否存在”过得了，“异步取状态”也正常。

同理 `window.dshDesktopShell`（主题上报、拖拽、最大化）也用 `initializationScript` 注入，内部转发到 Tauri 命令/事件。

## 五、标题栏取舍（影响视觉与工作量）

用户初衷是“常规 Tauri + 系统 WebView，天然轻快”——通常意味着用**系统原生标题栏**（`decorations: true`）：

- ✅ 收益：`theme-overlay.mjs` + `window-drag.mjs` 两整块可直接删除；跟系统主题、拖拽、最大化全部原生，最省事也最稳。
- ⚠️ 代价：dsh web 自己画了一套 header（logo 行 + 任务标签栏），现在 Electron 走 `titleBarStyle: 'hidden'` 把系统栏藏了。切成系统标题栏后会变成“系统标题栏 + dsh 自绘栏”两层，视觉变高、变割裂。

两条路：

| 路线 | 做法 | 适合 |
|---|---|---|
| 系统标题栏 | `decorations: true`，删两块模块，接受双层栏 | 优先省事、轻快、稳定 |
| 继续无边框 | `decorations: false` + `data-tauri-drag-region`（Tauri 原生支持拖拽区），系统按钮自行绘制 | 追求与现有 Electron 版视觉一致 |

**建议 PoC 先用系统标题栏**，把精力放在服务/更新桥；视觉一致性留到第二阶段再评估。

## 六、并存双壳的工程组织

```
package.json
  ├─ dev / desktop            → 现有 Electron（不动）
  ├─ desktop:tauri            → npm run tauri dev
  └─ desktop:tauri:build      → npm run tauri build
src-tauri/                    → 新增：Rust 壳（Cargo.toml、tauri.conf.json、src/main.rs、icons）
electron/                     → 原样保留
server.ts / plugins/ / src/   → 两壳共享，完全不动
```

- **身份隔离**：Tauri 壳用独立 `identifier`（如 `ai.deepseek.harness.tauri`）+ 独立 productName（如 `DeepSeek Harness Tauri`），避免与 Electron YXX 版和官方版互相覆盖安装。
- **共享 server 树**：Tauri 的 `externalBin` / `resources` 需把 `server.ts`、`src/`、`plugins/`、`vendor/`、`node_modules` 按需打包——与 `electron-builder.yml` 的 `extraResources` 等价，但配置写法不同，要重新列一遍。
- **boot sync 不受影响**：Tauri 壳不参与 `bootSyncInputHash()` 的输入树，无需改 `server.ts`；前端补丁照旧由服务启动时重放。

## 七、分阶段计划

| 阶段 | 目标 | 验收标准 | 预估 |
|---|---|---|---|
| P0 环境 | Rust/WebView2/sccache 确认（已完成，见 §2） | 能 `cargo check` 一个空 Tauri 工程 | 0.5 天 |
| P1 PoC | 拉起服务 + 加载 dsh UI + 系统标题栏 | 桌面窗口打开 `:3000`，UI 与 Electron 版功能一致、点击正常 | 1–1.5 天 |
| P2 桥对齐 | `dshDesktopShell` + `dshDesktop` carrier（含更新桥） | 设置页出现更新行；主题/拖拽/最大化正常 | 2–3 天 |
| P3 打包 | sidecar Node 固定版本 + 原生模块 ABI + 安装包 + 单实例 | 干净机器（仅 WebView2）安装后可开箱即用 | 1–2 天 |
| P4 取舍 | 对比体积/内存/兼容性，决定是否扶正 | 数据齐备，决策记录 | 0.5 天 |

**合计**：PoC ≈ 1.5 天；完整可替代壳 ≈ 5–8 人天。

## 八、风险清单

| 风险 | 影响 | 缓解 |
|---|---|---|
| WebView2 缺失（旧 Win10 / 离线机） | 应用无法启动 | 配置 WebView2 bootstrap 引导安装，或明确最低系统要求 |
| WebView2 版本随 Edge 漂移 | UI 特性兼容性不确定 | 设 `minimumWebviewVersion`，本机 159 足够新；PoC 重点验证 backdrop-filter 等特效 |
| sidecar Node 与原生模块 ABI 不符 | node-pty/koffi 加载失败，服务功能缺失 | 固定 Node 版本并为之重编原生模块；或 PoC 阶段依赖系统 Node |
| 更新桥 feed / 签名密钥 | 完整路线工作量与密钥管理 | PoC 先不暴露桥；完整路线用 `tauri-plugin-updater` 自建 feed |
| 双层标题栏视觉 | 与现有版不一致 | 系统标题栏 vs 无边框二选一，见 §5 |
| 文档版本漂移 | 按错版本迁移 | 以 `package.json` 为准，不信 README 里的旧版本号 |

## 九、一句话建议

先花 1.5 天做 P1 PoC：用系统 Node + 系统标题栏，把“拉服务 + 加载 UI + 点击不崩”跑通——这一步能验证 80% 的“轻快”收益和 WebView2 兼容性，且几乎不碰硬骨头。跑通后再决定要不要为更新桥和 sidecar 投入 P2/P3。并存双壳的代价只是多一个 `src-tauri/` 目录和两条 npm 脚本，风险可控。
