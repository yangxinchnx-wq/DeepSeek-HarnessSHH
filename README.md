# DeepSeek Harness

An open-source agent harness built on the **"Everything is a Plugin"** architecture powered by [Cordis](https://github.com/deepseek-ai/deepseek-harness) (dsh `0.2.3-alpha.4` — official tag `dsh-v0.2.3-alpha.4`, 2026-12-05; npm `latest` is still `0.2.2-rc.5`).

## Run Locally

**Prerequisites:** Node.js ≥ 24.9

1. Install dependencies:
   `npm install --legacy-peer-deps`
2. (Optional) set `DEEPSEEK_API_KEY` in `.env.local`
3. Start:
   `npm run dev` → open http://127.0.0.1:3000

Or run it as a desktop app (Electron shell, spawns the server itself):

   `npm run desktop`

Ports: `3000` Express server · `3080` dsh web · `3082` local LLM gateway.

## Upstream sync

This fork tracks the newest published official tag (`0.2.3-alpha.4`,
2026-12-05). Since `0.2.2-rc.5` upstream has added desktop settings v1 with
stable-channel convergence, document-portal hooks and React 18/19
compatibility for plugins, plugin-recommendation/connector state fixes,
damaged-session-frame recovery, a keyless mock-model WebWorker preview, plus
alpha.4's experimental auto-resume plugin, bulk workspace archiving and
startup/render performance work. The fork keeps its own additions on top —
the `dsh-harness-community` client plugin, group hub / MCP APIs, proxy
gateway, Luminex themes and the Electron shell — reapplied idempotently at
boot by `src/utils/dsh-upstream-sync.ts`.

## Desktop shell (Electron)

- `npm run desktop` — dev shell: single-instance window, spawns `server.ts` with
  the system Node (falls back to Electron's embedded Node when absent), reuses a
  server already listening on :3000, and kills the whole process tree on quit.
- `npm run desktop:build` — NSIS installer via electron-builder (config in
  `electron-builder.yml`; server tree ships under `resources/server`). Note:
  large output since the full `node_modules` is bundled with the server.
- Shell code: `electron/main.mjs`（入口/生命周期编排） + `electron/lib/`（启动策略、服务子进程、就绪探测、主题叠加层、拖拽钩子、窗口、开发热重载）。

## Layout

| Path | Purpose |
|---|---|
| `AGENTS.md` | AI 协作导航：拆分后的模块地图、约定与验证命令 |
| `server.ts` | Express host: local plugin host, group-hub / MCP-desktop APIs, Anthropic gateway, dsh spawn |
| `electron/main.mjs` + `electron/lib/` | Electron shell 入口（生命周期编排）与拆分模块：`config`、`app-policies`、`server-process`、`server-readiness`、`theme-overlay`、`window-drag`、`window`、`dev-reload` |
| `plugins/<id>/` + `src/utils/local-plugins.ts` | 本地功能插件（`plugin.json` + `client.js` / `server.ts`）；用 `npm run plugins -- list/enable/disable` 管理 |
| `src/utils/dsh-upstream-sync.ts` + `src/utils/dsh-upstream-sync/` | Boot-time upstream sync 入口；各节上游补丁（`web-search-split.ts`、`mcp-manager.ts`、`purge-community-bundle.ts` 等）与 **harness plugin builder** 按节拆分为独立模块 |
| `vendor/dsh-harness-community/` | Official client plugin (groups sidebar, browser tabs, Luminex theme, tooltips) |
| `vendor/dsh-superagent/` | Vendored Superagent console (Windows path fixes, MCP breadcrumb) |
| `src/utils/dsh-client-patches.ts` + `src/utils/dsh-client-patches/` | 客户端补丁入口；按上游 bundle 拆分的补丁模块与 UI 模板（`templates.ts` 等） |
| `plugins/theme/lib/luminex-theme.ts` | Luminex theme CSS/runtime generators（`theme` 插件的库模块，含 `design-tokens.ts`） |
| `workspaces/` | Runtime workspace state |

## Performance diagnostics

A slow click can be localised from logs and DevTools without guesswork:

1. **Proxy hop** — any request through :3000 taking ≥1.5s logs a
   `[proxy-slow] <method> <url> <status> ttfb=<ms> total=<ms>` line.
   `ttfb` isolates the wait on the dsh web hop; `total` adds body transfer.
   Set `DSH_SLOW_PROXY_MS=0` to mute, or a lower value to catch less severe cases.
2. **Render vs script** — DevTools → Performance → record one click → inspect
   Rasterize/Paint vs Scripting. A long Paint/Rasterize frame points at the
   software-rendered backdrop-filter mask, not at data fetching.
3. **RPC** — Network → WS → `/api/remote.mux` → frames. `pluginInventory/list`
   is a single in-memory RPC; a >1s roundtrip means host-side stalling, not the
   proxy. Frame-level timing is not logged yet (see T7 in the diagnostic report).
4. **Startup race** — Console → `modules.entries.state.syncing`; if true while
   clicking, wait for the `dsh web:` log line before opening the panel.
5. **Isolation switches** — `DSH_DISABLE_HARNESS_PLUGIN=1` boots without the UI
   plugin; `DSH_DISABLE_GPU=1` falls back to software rendering for A/B comparison
   (GPU compositing is the default; see `electron/lib/app-policies.mjs`).

## Architecture notes

- **No string-patching of client bundles.** Since dsh alpha ships minified client
  modules, all custom UI lives in `dsh-harness-community`, an official client
  plugin (`window.__ModuleLoader__` module with `apply(ctx)` + `ctx.slots`), assembled
  at boot by `buildHarnessClientPlugin()`. Version-proof: no upstream code anchors.
- Legacy rc.1 string patches were removed with the rc.3 upgrade; `dsh-client-patches.ts`
  remains only as the source for the extracted UI blocks.
- Set `DSH_DISABLE_HARNESS_PLUGIN=1` to boot without the UI plugin.
