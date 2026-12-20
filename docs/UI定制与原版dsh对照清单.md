# UI 定制与原版 dsh 对照清单

> 适用版本：@deepseek-ai/dsh 0.3.0-rc.4（2026-12-20 确认）。
> "原版"= 关闭 harness 插件（`DSH_DISABLE_HARNESS_PLUGIN=1`）且未打主题时的官方 dsh web 客户端。
> 当前主题：官方 stock 深/浅色为默认（2026-12-15 起），可选 preset-2「极简橙」/ preset-3「浅灰」两套自定义预设。

---

## 1. 主题层 —— `plugins/theme/lib/luminex-theme.ts`

原版只有官方深/浅两套配色。本项目重写了整套设计令牌并自带两套主题：

| 项目 | 内容 |
|---|---|
| **preset-2「极简橙」**（id 仍为 `preset-2`） | 仅浅色：`#E4E4E6` 画布、`#EFEFF2` 毛玻璃面板、`#DCDCE0` 凹陷井（engraved inner shadows）、`#FF6A2B` 橙色强调（**当前启用**） |
| **preset-3「浅灰」**（id 仍为 `preset-3`） | 仅浅色：Aurora 中性底 `#FAF9F6`（画布保持纯 surface-base，**其上不叠任何背景**——靛蓝光场曾被审计判为违反 DESIGN.md 并已移除，玻璃靠自身材质显形）；真实折射玻璃材质落在**导航层**（侧栏列、顶栏）与**唯一浮动卡片**（输入区 `.uV2eYG_card`），玻璃参数 `blur 16px / saturate 1.6 / alpha 0.14 / border 0.28 / shadow 0.22` 全部来自 `PRESET3_GLASS_TOKENS`；**填充是冷中性色 `rgba(107,114,128,.14)` 而非白色覆盖**（白叠白等于没画），再配 1px 高光边缘与接触阴影，玻璃才被眼睛读出来；输入内井、菜单、悬浮说明卡为实色板（正文不落玻璃、玻璃不套玻璃）；无 `backdrop-filter` 或 `prefers-reduced-transparency` 时降级为实色面板 |
| 令牌替换 | `--dsw-alias-*` / `--dsw-specific-*` 30+ 个设计变量整体覆盖（输入框、菜单、气泡、侧栏、滚动条、选中态）；preset-3 另发布 `--glass-*` 五个玻璃 token |
| 选中态 | 选中会话行**不带任何指示条/阴影标记** —— 行的 999px pill 圆角会把 inset 阴影弯成黑色月牙；选中态只由白色面板 + 细描边 + 柔影表达 |
| 玻璃层动效禁区 | 玻璃层内**不动画 `background-color`**（逐帧重采样会让 Chromium 把面板边缘画黑）；面板的 1px 描边改为透明，边缘线由内高光绘制；面板加 `will-change: backdrop-filter` 保持稳定合成层 |
| 令牌归位 | 两套主题的原始色值全部收进 `plugins/theme/lib/design-tokens.ts`（唯一 token 源，闸门按 `design-tokens` 排除）；preset-3 规则集源码级零裸色，由测试锁定 |
| 玻璃分布 | 真折射（`backdrop-filter`）只落在**顶栏 + 输入卡**两块小面积区域；侧栏列是每次切会话都会重绘的高面，保留玻璃观感（冷中性填充 + 镜面高光缘 + 接触阴影）但不做实时模糊 —— 软件渲染下 Chromium 会在重绘时把黑线画到行边缘 |
| 玻璃降级 | `@supports not (backdrop-filter)` → 实色面板；`prefers-reduced-transparency: reduce` → 实色面板；`prefers-reduced-motion: reduce` → 关闭过渡 |
| 自研 Tooltip | `#dsh-themed-tooltip-card` 多列提示卡片（标题/标签/双列/页脚），替代原生 title 提示；数据源是各组件的 `data-dsh-tip-*` 属性 |
| 主题方块图标 | 每个预设一枚专属图标：preset-2 新拟态井、preset-3 **玻璃透镜**（`preset3-glass-icon`） |
| 主题运行时 | `buildLuminexCanvasRuntimeCode()` 注入 canvas 动效 + 主题切换广播（body `data-dsh-theme-id`） |

## 2. 外壳层 —— `electron/main.mjs` + `electron/lib/`

| 项目 | 内容 |
|---|---|
| 无边框窗口 | `electron/lib/window.mjs`：`titleBarStyle: 'hidden'`，页面自己的 header 就是标题栏；`titleBarOverlay` 高度 48（`electron/lib/config.mjs` 的 `OVERLAY_HEIGHT`，与 `.wSkVaW_header` / `--dsh-app-tabbar-height` 对齐） |
| 窗口按钮颜色同步 | `electron/lib/theme-overlay.mjs`：`SHELL_THEME_OBSERVER_JS` 监听设置弹窗蒙层，透明标题栏只让 `symbolColor` 跟随主题（弹窗时随页面一起压暗） |
| 顶栏拖动 | `electron/lib/window-drag.mjs`：手动拖拽（rAF 节流 `setPosition`）；浏览器标签条区域 `-webkit-app-region: drag`，交互元素 no-drag 排除清单 |
| 渲染开关 | `electron/lib/app-policies.mjs`：GPU 合成默认启用，`DSH_DISABLE_GPU=1` 回退软件渲染；禁用 `CalculateNativeWinOcclusion` 防止遮挡节流卡死（`DSH_KEEP_WIN_OCCLUSION=1` 保留） |
| 图标 | 窗口/任务栏/打包 exe 全部换成 DeepSeek 鲸鱼（`electron/build/icon.ico`，路径解析在 `electron/lib/config.mjs`） |

## 3. harness 插件 —— `vendor/dsh-harness-community/glue.js` + `src/utils/dsh-client-patches/`

这是与原版**功能差异最大**的一层（原版完全没有这些组件）：

| 组件 | 说明 |
|---|---|
| **浏览器任务标签栏** | 顶栏一排会话标签（新建/关闭/拖拽排序/双击重命名/工作区角标/溢出滚动），原版只有单个会话头 |
| **会话↔标签双向同步** | 关标签→侧栏行隐藏；侧栏开→自动开标签；"新会话"总是新建（不再复用空白会话）并自动开标签；标题记忆（titleMemory）防自动标题覆盖 |
| **侧栏群组区** | 工作区列表下追加「自动化任务 / 群组」自定义分组区（`DshWorkspaceGroupsAndScheduleSection`），文件夹支持垂直拖拽重排序 |
| **群组房间** | 每个群组房间是一个特殊会话：行内 hover 显示 `nA·nB`（Agent/Bot 数）、成员状态脚注、双击换群头像；房间内有原生群聊栏（`DshGroupRoomNativeBar`） |
| **群组 Hub** | 自动化任务面板的多 Agent 群聊中枢（`DshMultiAgentGroupHub`）：模式切换条、房间列表、时间线、外部 Bot 消息（绿色左边条） |
| **原版元素移除** | HeroFish 鲸鱼动效 → null、官方品牌名/标 → null、hero preview 徽标移除 |
| **主页待机** | `noTabsHomeMode` 主页待机会话（homeStandbySessionId）机制 |

## 4. 行为补丁 —— `src/utils/dsh-upstream-sync.ts` + `src/utils/dsh-upstream-sync/`（minified 级）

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
| 主题 | 官方深/浅色 | 极简橙（id `preset-2`）新拟态暖橙浅色 + 浅灰（id `preset-3`）= Aurora 中性底 #FAF9F6，侧栏/顶栏/输入卡为 16px 模糊 · 1.6 倍饱和度的折射玻璃，靛蓝 #4F46E5 为唯一强调色 |
| 侧栏 | 工作区树 + 会话列表 | + 固定入口（插件/Superagent/自动化任务/破甲控制台）+ 群组文件夹（可拖拽）+ 群房间 |
| 提示 | 原生 tooltip | 定制多列提示卡片 |
| 新建会话 | 复用空白会话 | 每次新会话并自动开标签 |
| 关闭会话 | 会话保留在列表 | 关标签即从侧栏隐藏 |
| 窗口 | 标准系统标题栏 | 无边框自绘 + 鲸鱼图标 + 蒙层联动按钮色 |
| 工具 | — | + 破甲控制台、群组 Hub |

## 想看原版长什么样？

启动时加环境变量 `DSH_DISABLE_HARNESS_PLUGIN=1` 即可（标签栏/群组区/主题全部消失，接近原版；HeroFish/品牌位两处小补丁仍会生效）。日常启动不要带这个变量。
