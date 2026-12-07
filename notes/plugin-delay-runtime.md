# plugin-delay-runtime — DeepSeek Harness 运行时性能观测（只读）

- 日期：2026-11-24 22:55–23:10（本地 UTC+8）
- 对象：Express `:3000`（pid 22164，tsx server.ts）、dsh web `:3080`（pid 23060，`@deepseek-ai/dsh/bin.js web --port 3080`）、LLM 网关 `:3082`（与 22164 同进程，netstat 证实）
- 约束：全程只读，未重启/杀进程/改项目代码；测量用 curl.exe（TTFB=time_starttransfer）+ PowerShell Measure-Command(IWR)
- 当前实例日志：`.zwork/background/2026-11-24T14-55-52-893Z-zflgct.log`（即 22:55:52 本地启动）

## 1. 启动日志时间线（三份日志均为无时间戳的顺序流）

当前实例（zflgct.log，26 行）顺序：
1. `electron .`（desktop 脚本）→ `DeepSeek Harness server listening on http://0.0.0.0:3000`（Express 代理先起来）
2. `[dsh-upstream-sync] class "wSkVaW_headerSessionless" not found in bundle CSS (key: headerSessionless)`
3. `[dsh-upstream-sync] distinctive key "pageHeading" not found; falling back to legacy hash "dt"`
4. `[dsh-purge-community] Pre-boot initialization warning: ERR_UNSUPPORTED_ESM_URL_SCHEME ... Received protocol 'd:'`（含 tsx loader 栈：`defaultLoadSync` ← `register-nyXW-TH3.mjs`）
5. `[dsh-purge-community] 社区组件版本不一致（agent-loop 与 system-prompt 不同版本）…`（GBK 乱码显示：`瀹夸富缁勪欢鐗堟湰涓嶄竴鑷?…`）
6. `dsh web: http://127.0.0.1:3080/?token=[redacted]`
7. `[llm-deepseek-account] model listing … loaded 2 model(s)`
8. `[electron-shell] overlay: … / theme observer installed: true`

旧日志 `harness-3013.log`（dev/tsx, :3013）与 `desktop-shell.log`：同一告警序列，各自 **ESM 告警仅出现 1 次**；desktop-shell.log 在退出前 `model listing` 重复 8 次（周期性轮询，非启动关键路径），结尾 `all windows closed / quitting`。
日志无时间戳，无法给出各阶段毫秒数；顺序上 2–5 都发生在 Express listen 之后、dsh web 打印之前（上游同步+插件构建阶段）。

## 2. HTTP 实测（curl，两轮=冷/热；格式 ttfb/total 毫秒, 字节）

| 资源 (:3000, 经代理) | 体积 B | 冷 ttfb/total | 热 ttfb/total |
|---|---|---|---|
| `/` HTML | 42,535 | 16.4 / 16.5 | 3.9 / 4.0 |
| `/assets/index-Ciz7DZxv.js` | 1,093,870 | 5.5 / 8.8 | 4.7 / 7.2 |
| `/assets/vendor-BUMdD3V7.js` | 741,528 | 29.5 / **30.8** | 26.4 / **28.0**（恒定最慢单请求） |
| `/assets/vendor-DV2921Zo.css` | 27,312 | 3.4 / 3.5 | 2.9 / 2.9 |
| `/assets/index-CSAdOBx6.css` | 92,252 | 4.1 / 4.2 | 3.5 / 3.8 |
| `/plugins/??dsh-client-modules/client.js`（bootstrap） | 25,885 | 3.0 / 3.0 | 3.5 / 3.6 |
| `/plugins/??dsh-purge-community/client.js` | 631,975 | 6.4 / 8.1 | 3.0 / 4.0 |
| `/plugins/??dsh-harness-community/client.js` | 564,905 | 6.7 / 7.7 | 23.3 / 24.9（热轮偶发尖峰） |
| `/plugins/??dsh-superagent/client.js` | 461,112 | 5.1 / 5.9 | 3.1 / 5.2 |
| `/plugins/??…BATCH1 56 模块…&rev=b2e738c61b64` | **5,593,735** | 4.0 / 18.4 | 3.9 / 16.0 |
| `/plugins/??…BATCH2 20 模块(含 purge/harness/superagent)…&rev=3a8905cd1569` | **3,709,774** | 3.6 / 15.2 | 2.8 / 9.3 |

- 首页引导总载荷 ≈ **12.98 MB**，冷轮合计 122.1 ms、热轮合计 108.9 ms（聚合冷热差仅 ~13 ms）；单项冷热差最大：HTML 12.5 ms、BATCH2 5.9 ms。
- IWR Measure-Command 复核：`/` 82.9 ms、`/api/mcp-settings` 12.0 ms、`/api/superagent-groups` 10.5 ms（IWR/PS 自身开销主导，curl 数字更可信）。
- 直连 `:3080/` 无 token → **401**（body=`dsh web authentication required; reopen the URL printed by dsh web.`，68B，3.7 ms）；但 `:3080/assets/index-Ciz7DZxv.js` 无 token → **200**（5.6 ms）——静态资源不受 token 保护。
- `:3082/` 网关根：200，2.0 ms，49 B。
- `:3000/api/plugins` → 404（插件管理走 dsh 的 remote.mux RPC，非 REST）。

### 缓存响应头（关键发现）
- `/plugins/…`（插件 bundle）→ `cache-control: no-store, no-cache, must-revalidate`。server.ts:647 明确对 `text/html` 与 **`/plugins/` 前缀** 强制 no-store。rev 已是内容寻址（`&rev=…`），no-store 并无必要；后果是每次启动都全量重下 ~9.3 MB 插件 JS，且**无法进入 HTTP 缓存/V8 code cache**，全量重新解析执行。
- `/assets/*.js` → `cache-control: no-cache` + etag（每次协商，可 304）。

## 3. :3000 无鉴权 API 实测（无需 token，server.ts:574-591 在 `await dshReadyPromise` 之前处理）

| API | 体积 | 冷 | 热 |
|---|---|---|---|
| GET `/api/mcp-settings` | 6,118 B | 1.79 ms | 1.65 ms |
| GET `/api/superagent-groups` | 8,209 B | 1.53 ms | 1.31 ms |

响应都在 2 ms 内——**服务端 API 层不是瓶颈**。安全备注（题外）：这两个 API 无 token 即可读。

## 4. 进程健康（快照 23:00 前后，CPU=累计秒）

**Harness 进程组（被测对象，总体健康）：**
| PID | 角色 | CPU s | PM MB | WS MB | Handles |
|---|---|---|---|---|---|
| 29636 | electron 主进程（`electron .`） | 4.05 | 38.6 | 108 | 980 |
| 24016 | **electron renderer** | **38.25** | 126 | 232 | 376 |
| 11348 | electron GPU（`--use-angle=d3d11-warp-webgl` 软件渲染） | 8.33 | 38.6 | 113 | 408 |
| 6520 | electron network utility | 0.67 | 13.9 | 58 | 356 |
| 16656 | electron 辅助（4 MB） | 0.08 | 0.7 | 4 | 68 |
| 22164 | node Express :3000 + :3082（tsx server.ts） | 2.84 | 108.6 | 100 | 341 |
| 23060 | node dsh web :3080（bin.js web） | 19.64 | **467** | 448 | 398 |

**无关负载（同机 SoloForge 应用，非本项目）：** node 2160（CPU 88.1 s / PM 761 MB）+ SoloForge electron 组（GPU 3408: 44.9 s；renderer 18392: 43.1 s、29228: 22.7 s）——构成后台 CPU 竞争。

Renderer 关键启动参数（24016 命令行）：`--disable-gpu-compositing`；GPU 进程 11348：`--use-gl=angle --use-angle=d3d11-warp-webgl`（WARP = 纯 CPU 软件光栅化）→ **UI 合成/绘制走软件路径**。

## 5. dsh-purge-community ESM loader 告警：是否每次模块加载都触发？

**否——每次进程启动仅 1 次（pre-boot），不是每次模块加载。**
- 证据：zflgct.log（运行约 8 h）中该告警仅 1 条；harness-3013.log、desktop-shell.log 各仅 1 条。
- 告警文本/相关代码位于 `node_modules/dsh-purge-community`（18 个文件含 `ESM_URL_SCHEME`/`pathToFileURL`/`initialization warning`，如 `lib/rollback-transaction.js`、`scripts/bootstrap-install.mjs`）；栈显示是 tsx ESM loader hook（`register-nyXW-TH3.mjs`）在 pre-boot 动态 import 收到 `D:\` 绝对路径（Windows 必须 file:// URL）时抛 `ERR_UNSUPPORTED_ESM_URL_SCHEME`。确切发射点（具体文件/行）待证：select/foreach 管道变量被外层 shell 吞掉，未能打印到文件级定位。

## 6. 结论：最可疑的运行时瓶颈

按排除法：
1. **网络/HTTP 层排除**：全站 12.98 MB 载荷冷轮聚合 122 ms、单请求最大 30.8 ms、冷热差 ≤6 ms（HTML 12.5 ms）；API 1–2 ms。均远不足以解释"点击内置插件后很久才显示"。
2. **最可疑：renderer 端 JS 解析/执行 + 软件渲染**
   - 首屏需 parse/eval ~12.9 MB JS（76 个插件 client 模块 + vendor/index bundle）；`/plugins/` 强制 no-store → 无 HTTP 缓存也无 V8 code cache，每次会话全量重来；renderer 24016 CPU 38.25 s 是 harness 进程组最高，符合 CPU-bound JS 特征。
   - `--disable-gpu-compositing` + GPU 进程 `d3d11-warp`（软件 WebGL/合成）→ 绘制成本落在 CPU。
   - 同机 SoloForge 进程组（node 761 MB/88 s CPU + 3 个高 CPU electron）构成后台竞争。
3. 次要：dsh web 23060 PM 467 MB 偏高（状态/缓存），CPU 19.6 s 正常，暂不构成瓶颈。

### 待证项
- 内置插件面板打开时触发的 remote.mux RPC 计时（需 token/协议解析，未测）——建议用 DevTools Performance 对 renderer 24016 录制一次点击。
- ESM 告警精确发射文件（dsh-purge-community 包内定位到文件级）。
- `vendor-BUMdD3V7.js` 恒定 ~28 ms（741 KB≈26 MB/s，远低于 BATCH1 的 300 MB/s）的原因（未压缩传输/冷盘读）。
- `model listing` 8 次轮询的周期来源（desktop-shell.log）。

### 建议（不改代码的观察项 / 后续修复方向）
- server.ts:647 对 `/plugins/` 的 no-store 可放宽为长缓存（rev 内容寻址已保证失效正确性）——预计显著降低每次会话的 JS 重解析成本。
- 电子壳去除 `--disable-gpu-compositing`/WARP 软渲染（若为兼容性兜底，评估代价）。
