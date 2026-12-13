# UI 定制与原版 dsh 对照清单

> 适用版本：@deepseek-ai/dsh 0.2.2-rc.5（2026-11-28 确认）。
> "原版"= 关闭 harness 插件（`DSH_DISABLE_HARNESS_PLUGIN=1`）且未打主题时的官方 dsh web 客户端。
> 当前启用状态：**preset-2 新拟态主题**（启动日志 `theme=preset-2`）。
>
> **2026-12-08 基线复核**：`package.json` 依赖已升至 `@deepseek-ai/dsh 0.2.3-alpha.4`（本文原写 0.2.2-rc.5）。主题锚点（`LUMINEX_PRESET_ID` / `PRESET2_ID`、`data-dsh-theme-id`、`buildLuminexCanvasRuntimeCode`）在 `src/utils/luminex-theme.ts` 与 `dsh-upstream-sync.ts` 中仍在；结构结论未变，像素级差异如有上游主题迭代以运行时报为准。

---

## 1. 主题层 —— `src/utils/luminex-theme.ts`

原版只有官方深/浅两套配色。本项目重写了整套设计令牌并自带两套主题：

| 项目 | 内容 |
|---|---|
| **preset-1「Luminex」** | Apple Liquid Glass 风格暗色钛板（`#1f2230` 系），带**暗/亮 studio 双模式**（右上角拉拽切换胶囊 `dsh_cpt_capsule`、mini slider 开关）、SVG 底图、玻璃拟态模糊、orchid/indigo 辉光 |
| **preset-2「Soft Neumorphism」** | 仅浅色：`#E4E4E6` 画布、`#EFEFF2` 毛玻璃面板、`#DCDCE0` 凹陷井（engraved inner shadows）、`#FF6A2B` 橙色强调（**当前启用**） |
| 令牌替换 | `--dsw-alias-*` / `--dsw-specific-*` 30+ 个设计变量整体覆盖（输入框、菜单、气泡、侧栏、滚动条、选中态） |
| 自研 Tooltip | `#dsh-themed-tooltip-card` 多列提示卡片（标题/标签/双列/页脚），替代原生 title 提示；数据源是各组件的 `data-dsh-tip-*` 属性 |
| 主题运行时 | `buildLuminexCanvasRuntimeCode()` 注入 canvas 动效 + 主题切换广播（body `data-dsh-theme-id`） |

## 2. 外壳层 —— `electron/main.mjs`

| 项目 | 内容 |
|---|---|
| 无边框窗口 | `titleBarStyle: 'hidden'`，页面自己的 header 就是标题栏；`titleBarOverlay` 高度 52 与 `.wSkVaW_header` 对齐 |
| 窗口按钮颜色同步 | `SHELL_THEME_OBSERVER_JS` 监听设置弹窗蒙层，把蒙层色混合进 `setTitleBarOverlay`（弹窗时标题栏随页面一起压暗） |
| 顶栏拖动 | 浏览器标签条区域 `-webkit-app-region: drag`，交互元素 no-drag 排除清单 |
| 渲染开关 | `DSH_ALLOW_GPU=1` 选择性启用核显硬件路径；禁用 `CalculateNativeWinOcclusion` 防止遮挡节流卡死 |
| 图标 | 窗口/任务栏/打包 exe 全部换成 DeepSeek 鲸鱼（`electron/build/icon.ico`） |

## 3. harness 插件 —— `vendor/dsh-harness-community/glue.js` + `src/utils/dsh-client-patches.ts`

这是与原版**功能差异最大**的一层（原版完全没有这些组件）：

| 组件 | 说明 |
|---|---|
| **浏览器任务标签栏** | 顶栏一排会话标签（新建/关闭/拖拽排序/双击重命名/工作区角标/溢出滚动），原版只有单个会话头 |
| **会话↔标签双向同步** | 关标签→侧栏行隐藏；侧栏开→自动开标签；"新会话"总是新建（不再复用空白会话）并自动开标签；标题记忆（titleMemory）防自动标题覆盖 |
| **侧栏群组区** | 工作区列表下追加「自动化任务 / 群组」自定义分组区（`DshWorkspaceGroupsAndScheduleSection`），文件夹支持垂直拖拽重排序 |
| **群组房间** | 每个群组房间是一个特殊会话：行内 hover 显示 `nA·nB`（Agent/Bot 数）、成员状态脚注、双击换群头像；房间内有原生群聊栏（`DshGroupRoomNativeBar`） |
| **群组 Hub** | 自动化任务面板的多 Agent 群聊中枢（`DshMultiAgentGroupHub`）：模式切换条、房间列表、时间线、外部 Bot 消息（绿色左边条） |
| **SSH 运行时** | `SSH_CLIENT_RUNTIME_COMPONENTS` 注入终端客户端组件 |
| **原版元素移除** | HeroFish 鲸鱼动效 → null、官方品牌名/标 → null、hero preview 徽标移除 |
| **主页待机** | `noTabsHomeMode` 主页待机会话（homeStandbySessionId）机制 |

## 4. 行为补丁 —— `src/utils/dsh-upstream-sync.ts`（minified 级）

直接改写上游压缩 bundle 的行为（约 20 处），主要包括：

- `mainSessionId` / `orderByRecency` / `sessionVisible` / `sessionTitle` / `groupByWorkspace` / `sectionMembers` 全部改为 **tab store 驱动**（标签顺序即侧栏顺序、关闭即隐藏、自定义标题优先）
- 会话按 cwd 归入对应工作区（extraIds 补齐）、置顶/水位线逻辑配合标签体系
- dsh-web-app / typert / theme / agent-team / api-remotes 等模块的 host 侧补丁

## 5. 服务层 —— `server.ts`

- **boot-sync 签名守卫**（T2）：插件产物 immutable 缓存，二次启动 0 重新下载（省 ~8.9MB/次）
- `/plugins/` 缓存策略修复（尊重上游 immutable 头）
- dsh-purge-community 预置（提示注入/预设/host 补丁，随 boot 应用）

---

## 用户视角速览：原版 vs 现在

| 区域 | 原版 dsh | 现在 |
|---|---|---|
| 顶栏 | 官方 logo 行 | 自绘浏览器式会话标签栏 |
| 主题 | 官方深/浅色 | preset-2 新拟态浅色（可选 preset-1 玻璃拟态暗色） |
| 侧栏 | 工作区树 + 会话列表 | + 固定入口（插件/Superagent/自动化任务/破甲控制台）+ 群组文件夹（可拖拽）+ 群房间 |
| 提示 | 原生 tooltip | 定制多列提示卡片 |
| 新建会话 | 复用空白会话 | 每次新会话并自动开标签 |
| 关闭会话 | 会话保留在列表 | 关标签即从侧栏隐藏 |
| 窗口 | 标准系统标题栏 | 无边框自绘 + 鲸鱼图标 + 蒙层联动按钮色 |
| 工具 | — | + 破甲控制台、群组 Hub、SSH 终端 |

## 想看原版长什么样？

启动时加环境变量 `DSH_DISABLE_HARNESS_PLUGIN=1` 即可（标签栏/群组区/主题全部消失，接近原版；HeroFish/品牌位两处小补丁仍会生效）。日常启动不要带这个变量。
