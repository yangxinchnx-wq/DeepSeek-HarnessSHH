// dsh-harness-community — official client module glue.
// Assembled at boot by dsh-upstream-sync (placeholders replaced):
//   __BLOCK_TABS__ / __BLOCK_GROUPS__ / __BLOCK_HUB__ / __BLOCK_THEME_RUNTIME__
//   __LUMINEX_CSS__ / __CLASS_MAPS__
// All UI/logic blocks are ported verbatim from the legacy string-patch layer
// (single source of truth stays src/utils/*); this glue only wires them into
// the official client-module API so upgrades cannot silently break them.
window.__ModuleLoader__.load({ id: "dsh-harness-community", factory: (require) => {
var module = { exports: {} };
var exports = module.exports;
var react = require("react");
// React 19 exposes createRoot from react-dom/client, not the react-dom root
// entry. Fall back to the legacy entry for older bundles.
var react_dom = (() => { try { const c = require("react-dom/client"); if (c && typeof c.createRoot === "function") return c; } catch (_e) {} return require("react-dom"); })();
// Injected store blocks inside the upstream bundles cannot see this module scope.
// Publish flushSync so their emit() can flush synchronously without a ReferenceError.
try {
  globalThis.__dshFlushSync = typeof react_dom.flushSync === "function" ? react_dom.flushSync.bind(react_dom) : undefined;
} catch (_e) {}
var react_jsx_runtime = require("react/jsx-runtime");
var _deepseek_ai_dsh_client_ui_primitives = require("@deepseek-ai/dsh-client-ui-primitives");
// Some injected blocks are written against the `/client` entry alias; bind it too so
// they cannot throw ReferenceError inside this bundle scope.
var _deepseek_ai_dsh_client_ui_primitives_client = (() => {
  try { return require("@deepseek-ai/dsh-client-ui-primitives/client"); } catch (_e) { return _deepseek_ai_dsh_client_ui_primitives; }
})();
var workspaceDisplayTitle = function (title, localizedDefault) {
  return title === "default-workspace" ? (localizedDefault || "Default workspace") : title;
};
if (typeof window !== "undefined" && !window.__dshResizeObserverGuardInstalled) {
  window.__dshResizeObserverGuardInstalled = true;
  if (typeof window.ResizeObserver === "function") {
    var NativeResizeObserver = window.ResizeObserver;
    var SafeResizeObserver = function (callback) {
      var rafId = 0;
      var latestEntries = null;
      var disconnected = false;
      var observer = new NativeResizeObserver(function (entries, obs) {
        if (disconnected) return;
        latestEntries = entries;
        if (rafId) return;
        rafId = window.requestAnimationFrame(function () {
          rafId = 0;
          if (disconnected || !latestEntries) return;
          var batch = latestEntries;
          latestEntries = null;
          callback(batch, obs);
        });
      });
      var origObserve = observer.observe.bind(observer);
      observer.observe = function () {
        disconnected = false;
        return origObserve.apply(observer, arguments);
      };
      var origDisconnect = observer.disconnect.bind(observer);
      observer.disconnect = function () {
        disconnected = true;
        latestEntries = null;
        if (rafId) {
          window.cancelAnimationFrame(rafId);
          rafId = 0;
        }
        return origDisconnect();
      };
      return observer;
    };
    SafeResizeObserver.prototype = NativeResizeObserver.prototype;
    try { window.ResizeObserver = SafeResizeObserver; } catch (_e) {}
  }
  window.addEventListener("error", function (event) {
    var msg = event && typeof event.message === "string" ? event.message : "";
    if (msg.indexOf("ResizeObserver loop") !== -1) {
      event.stopImmediatePropagation();
      event.preventDefault();
    }
  }, true);
}

var clsx = function () {
  var out = [];
  for (var i = 0; i < arguments.length; i++) {
    var a = arguments[i];
    if (!a) continue;
    if (Array.isArray(a)) out.push(clsx.apply(null, a));
    else out.push(String(a));
  }
  return out.filter(Boolean).join(" ");
};

/*__CLASS_MAPS__*/

/*__BLOCK_SSH_RUNTIME__*/

/*__BLOCK_TABS__*/

/*__BLOCK_GROUPS__*/

/*__BLOCK_HUB__*/

/*__BLOCK_GROUP_BAR__*/

var CSS_EXTRA = [
  // App-level top bar (user request): the title strip holds ONLY the session tab
  // strip. It is portalled to <body> (see the tabs-bar mount's findAnchor) and
  // spans from the sidebar's right edge to the window buttons, so the sidebar
  // keeps its own top row (新会话 + 收起侧边栏) at the very top where it always
  // was, and the native min/max/close block keeps a reserved corner instead of
  // sitting on top of another control (it used to cover the right panel's strip).
  String.raw`:root{--dsh-app-tabbar-height:48px;--dsh-window-controls-width:150px}`,
  String.raw`[data-dsh-harness-tabs-anchor="1"]{position:fixed;top:0;left:var(--dsh-tabbar-left,0px);right:0;height:var(--dsh-app-tabbar-height);box-sizing:border-box;display:flex;align-items:center;padding:0 12px 0 10px;z-index:50;-webkit-app-region:drag}`,
  // Desktop shell only: the native min/max/close block owns the top-right corner.
  String.raw`body[data-dsh-desktop="1"] [data-dsh-harness-tabs-anchor="1"]{padding-right:var(--dsh-window-controls-width)}`,
  String.raw`[data-dsh-harness-tabs-anchor="1"]>[data-dsh-harness-portal="tabs-bar"]{display:flex;align-items:center;flex:1 1 auto;min-width:0;height:100%}`,
  // Conversation + right panel start under the title strip; the sidebar is lifted
  // back to y=0 so its logo/new-session row lines up with the strip.
  String.raw`.pI_x6G_frame{padding-top:var(--dsh-app-tabbar-height)!important}`,
  String.raw`.pI_x6G_sidebarCol{margin-top:calc(-1 * var(--dsh-app-tabbar-height))!important}`,
  // Sidebar top row alignment (user request): the tab strip, the collapse toggle
  // and 新会话 share one baseline — every item is centered in the strip. The
  // sidebar root's 6px top padding plus the bundle's pinned `top:9px` rule
  // otherwise drop that row below the strip center, so lift the logo row by
  // (padding 6px − half the strip's growth past 40px) and re-pin the button at
  // (strip − 34px) / 2. The `html body` prefix out-specifies the sidebar bundle's
  // own `!important` rule (same class specificity, injected in another <style>).
  String.raw`html body .hHd-Xa_root:not(.hHd-Xa_collapsed) .hHd-Xa_logoRow{position:relative!important;top:calc(-6px + (var(--dsh-app-tabbar-height) - 40px) / 2)!important}`,
  String.raw`html body .hHd-Xa_root:not(.hHd-Xa_collapsed) .hHd-Xa_newSession{top:calc((var(--dsh-app-tabbar-height) - 34px) / 2)!important}`,
  // Conversation header keeps the upstream layout (title row above the view
  // pills). The patched header only wraps the slot, so promote the wrapper's
  // children to header grid items via display:contents. Blank views (hero /
  // group room) keep the upstream empty header.
  String.raw`.wSkVaW_header>.wSkVaW_titleRow{display:contents!important}`,
  String.raw`.wSkVaW_header.wSkVaW_headerBlank .wSkVaW_titleRow{display:none!important}`,
  // Let tabs shrink (browser-style) instead of clipping under the sticky "+".
  String.raw`[data-dsh-harness-tabs-anchor="1"] [data-dsh-harness-portal="tabs-bar"] .wSkVaW_browserTab{flex:0 1 168px!important;min-width:112px!important}`,
  // Upstream header geometry: 76px when the session view tabs are present, otherwise
  // auto with a 10px bottom pad — exactly what the official .wSkVaW_header rules do.
  // The old fixed 54px band (a fork hack) is gone; only the border/transition stay.
  String.raw`.wSkVaW_header,.wSkVaW_header.wSkVaW_headerBlank,.wSkVaW_header:where(:not(:has(.wSkVaW_tabs))){border-bottom-width:.5px!important;border-bottom-style:solid!important;transition:border-bottom-color .24s ease}`,
  String.raw`.wSkVaW_header.wSkVaW_headerBlank{border-bottom-color:transparent!important}`,
  // Prevent horizontal scrollbar flicker / jitter during session transitions.
  String.raw`.wSkVaW_scrollBody{overflow-x:clip!important}`,
  // Smooth, calm transitions for top tabs, left sidebar rows, preset seat, and composer stack.
  String.raw`.wSkVaW_browserTab{transition:background-color .24s cubic-bezier(.22,1,.36,1),border-color .24s cubic-bezier(.22,1,.36,1),color .2s ease,box-shadow .24s cubic-bezier(.22,1,.36,1)!important}`,
  String.raw`.wSkVaW_browserTab:active:not(.wSkVaW_browserTabDragging){transform:none!important}`,
  String.raw`.YDXeBa_sessionRow{transition:background-color .24s cubic-bezier(.22,1,.36,1),border-color .24s cubic-bezier(.22,1,.36,1),color .2s ease,box-shadow .24s cubic-bezier(.22,1,.36,1)!important}`,
  String.raw`.cubgiG_seat{transition:background-color .22s cubic-bezier(.22,1,.36,1),color .2s cubic-bezier(.22,1,.36,1),opacity .22s cubic-bezier(.22,1,.36,1),box-shadow .22s cubic-bezier(.22,1,.36,1)!important}`,
  String.raw`.cubgiG_seatLabel{transition:opacity .2s ease,color .2s ease}`,
  String.raw`.wSkVaW_heroWorkspaceRow button{transition:background-color .22s cubic-bezier(.22,1,.36,1),border-color .22s cubic-bezier(.22,1,.36,1),color .2s cubic-bezier(.22,1,.36,1),opacity .22s cubic-bezier(.22,1,.36,1)}`,
  String.raw`.uV2eYG_card{transition:box-shadow .26s cubic-bezier(.22,1,.36,1),border-color .26s cubic-bezier(.22,1,.36,1),background-color .26s cubic-bezier(.22,1,.36,1),opacity .26s cubic-bezier(.22,1,.36,1)}`,
  // Instant, zero-jitter session switches (no slide/fade/opacity dip on the main stage).
  String.raw`.wSkVaW_root[data-phase="settling"] .wSkVaW_composerSeat,.wSkVaW_embeddedBody[data-content-phase="settling"] .wSkVaW_composerSeat{visibility:visible!important;opacity:1!important;margin-top:auto;position:sticky;bottom:0;transition:none!important}`,
  String.raw`.wSkVaW_root[data-phase="settling"] .wSkVaW_scrollBody,.wSkVaW_root[data-phase="settling"] .wSkVaW_scrollBody .wSkVaW_viewArea,.wSkVaW_root[data-phase="active"] .wSkVaW_scrollBody{opacity:1!important;transition:none!important}`,
  // The native window caption is transparent now (electron/main.mjs), so the legacy
  // opaque #dsh-titlebar-fill strip is gone — it used to paint a solid band across
  // the top and read as a color block under the min/max/close buttons.
  // FIX 1: Settings dialog is portalled to <body>; make sure Electron's frameless
  // drag region never swallows clicks on its controls (close X in particular).
  String.raw`[data-shortcut-modal="settings"],.VOzbGW_overlay,.VOzbGW_panel,.VOzbGW_panel *{-webkit-app-region:no-drag!important}`,
  // Light-theme tooltips (user request): upstream paints every tooltip on the
  // inverse surface (#2c2c2e), so hovering the sidebar's 收起侧边栏 button popped
  // a black plate over the light UI. Light themes get a light bubble with a
  // hairline + soft shadow; dark themes keep the stock dark bubble.
  String.raw`body:not([data-dsh-stock-mode="1"]):not([data-ds-dark-theme]){--dsw-alias-tooltip-bg:var(--dsw-alias-bg-layer-1,#FFFFFF)!important;--dsw-alias-tooltip-label:var(--dsw-alias-label-primary,#1F2329)!important;--dsw-alias-tooltip-key-bg:rgba(15,23,42,.06)!important}`,
  String.raw`body:not([data-dsh-stock-mode="1"]):not([data-ds-dark-theme]) [role="tooltip"]{border:1px solid var(--dsw-alias-border-l3,rgba(15,23,42,.10));box-shadow:0 8px 20px -8px rgba(15,23,42,.24)}`,
  // FIX 4: tooltip shortcut-key badge shipped by dsh is dark-on-dark in light
  // themes ("收起侧边栏 Ctrl+Alt+B"). Give it a readable light chip everywhere
  // except the genuinely dark liquid-glass/gray-dark presets.
  // CSS-module class names changed shape across upstream builds (`_keys_ab12` →
  // `i0VJLG_keys`), so match the suffix only — the old `_keys_` selector stopped
  // matching and the badge fell back to its near-black default (a solid dark
  // block behind the tooltip label).
  String.raw`[role="tooltip"] [class*="_keys"],[role="tooltip"] [class*="_joined"]{background:rgba(15,23,42,.08)!important;color:#1f2430!important;border:1px solid rgba(15,23,42,.12)!important;box-shadow:none!important}`,
  String.raw`body[data-ds-dark-theme]:not([data-dsh-stock-mode="1"]):not([data-dsh-theme-id="preset-2"]) [role="tooltip"] [class*="_keys"],body[data-ds-dark-theme]:not([data-dsh-stock-mode="1"]):not([data-dsh-theme-id="preset-2"]) [role="tooltip"] [class*="_joined"]{background:rgba(255,255,255,.14)!important;color:#f1f5f9!important;border-color:rgba(255,255,255,.18)!important}`,
  // Global-nav sidebar toggle: the native expand/collapse control lives in the
  // conversation header corner, which the opened right panel itself can cover —
  // once that happens there is no visible way to close the panel. A permanent
  // icon button sits right after the nav's 更多 button instead (user request).
  String.raw`[data-dsh-nav-sidebar-toggle]{display:inline-flex!important;align-items:center;justify-content:center;width:34px;height:34px;border-radius:10px;border:none;background:transparent;color:var(--dsw-alias-label-secondary,#6E7180);cursor:pointer;flex:0 0 auto;padding:0;margin-left:2px;transition:background .16s ease,color .16s ease,box-shadow .16s ease,border-color .16s ease,transform .16s ease}`,
  String.raw`[data-dsh-nav-sidebar-toggle]:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(0,0,0,.06))!important;color:var(--dsw-alias-label-primary,#2B2D38)}`,
  String.raw`[data-dsh-nav-sidebar-toggle="open"]{background:var(--dsw-alias-state-business-tertiary,rgba(255,106,43,.14))!important;color:var(--dsw-alias-state-business-primary,#FF6A2B)}`,
  // Preset-2 is a neumorphic light theme: a borderless 1.3px outline icon on a
  // flat canvas reads as a stray empty square. Give the button a soft raised
  // plate so it reads as a control (and keep the open state accent).
  String.raw`body[data-dsh-theme-id="preset-2"] [data-dsh-nav-sidebar-toggle]{background:var(--dsw-alias-bg-layer-1,#EFEFF2)!important;border:1px solid var(--dsw-alias-border-l3,rgba(0,0,0,.06))!important;box-shadow:2px 2px 5px rgba(0,0,0,.06),-2px -2px 5px rgba(255,255,255,.9)!important;color:var(--dsw-alias-label-secondary,#6E7180)!important}`,
  String.raw`body[data-dsh-theme-id="preset-2"] [data-dsh-nav-sidebar-toggle]:hover{background:var(--dsw-alias-interactive-bg-hover,#E6E6EA)!important;color:var(--dsw-alias-label-primary,#2B2D38)!important}`,
  String.raw`body[data-dsh-theme-id="preset-2"] [data-dsh-nav-sidebar-toggle="open"]{background:var(--dsw-alias-state-business-tertiary,rgba(255,106,43,.14))!important;color:#FF6A2B!important;border-color:rgba(255,106,43,.30)!important}`,
  String.raw`/* --- Provider picker (Cherry-style, theme-aware) --- */`,
  String.raw`.dsh-pp-field{position:relative!important}`,
  String.raw`.dsh-pp-btn{display:flex;align-items:center;gap:10px;width:100%;min-width:0;height:38px;padding:0 10px 0 8px;border-radius:12px;border:1px solid var(--dsw-alias-border-l2,rgba(120,120,130,.22));background:var(--dsw-alias-bg-layer-1,#EFF0F2);color:var(--dsw-alias-label-primary,#2B2D38);font:inherit;font-size:13px;line-height:1;text-align:left;cursor:pointer;box-shadow:inset 0 1px 0 rgba(255,255,255,.85),0 1px 2px rgba(0,0,0,.06);transition:box-shadow .16s,border-color .16s,background .16s}`,
  String.raw`.dsh-pp-btn:hover{border-color:var(--dsw-alias-border-l3,rgba(120,120,130,.35));background:var(--dsw-alias-bg-layer-2,#E9EAED)}`,
  String.raw`.dsh-pp-btn[data-open="1"]{border-color:var(--dsw-alias-state-business-primary,#FF6A2B);box-shadow:0 0 0 3px rgba(255,106,43,.14)}`,
  // Provider badges now carry the real vendor mark: a light "app icon" tile
  // with the brand logo inside, so single-colour marks are tinted by `color`,
  // multi-colour marks keep their own fills, and unknown ids fall back to the
  // old coloured-glyph tile.
  String.raw`.dsh-pp-ico{flex:0 0 auto;width:22px;height:22px;border-radius:7px;display:grid;place-items:center;overflow:hidden;background:#FFFFFF;color:#2B2D38;font:700 9.5px/1 var(--dsw-alias-font-sans,system-ui);letter-spacing:.2px;box-shadow:inset 0 0 0 1px rgba(10,12,20,.10),0 1px 2px rgba(10,12,20,.06)}`,
  String.raw`.dsh-pp-ico>svg{width:15px;height:15px;display:block;flex:0 0 auto}`,
  String.raw`.dsh-pp-ico[data-glyph="1"]{color:#fff;box-shadow:inset 0 1px 0 rgba(255,255,255,.25)}`,
  String.raw`.dsh-pp-name{flex:1 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}`,
  String.raw`.dsh-pp-chev{flex:0 0 auto;display:inline-flex;color:var(--dsw-alias-label-tertiary,#8A8D99);transition:transform .18s}`,
  String.raw`.dsh-pp-btn[data-open="1"] .dsh-pp-chev{transform:rotate(180deg)}`,
  String.raw`.dsh-pp-pop{position:fixed;z-index:2147483000;display:flex;flex-direction:column;gap:6px;padding:8px;border-radius:16px;border:1px solid var(--dsw-alias-border-l2,rgba(120,120,130,.2));background:var(--dsw-alias-bg-layer-1,#F4F4F6);box-shadow:0 18px 42px -14px rgba(0,0,0,.32),0 2px 8px -2px rgba(0,0,0,.12),inset 0 1px 0 rgba(255,255,255,.9);animation:dsh-pp-in .14s ease-out;box-sizing:border-box}`,
  String.raw`@keyframes dsh-pp-in{from{opacity:0;transform:translateY(-4px)}to{opacity:1;transform:none}}`,
  String.raw`.dsh-pp-search{flex:0 0 auto;display:flex;align-items:center;gap:8px;height:34px;padding:0 10px;border-radius:10px;background:var(--dsw-alias-bg-layer-2,#E7E8EB);box-shadow:inset 1px 1px 3px rgba(0,0,0,.08),inset -1px -1px 2px rgba(255,255,255,.9);color:var(--dsw-alias-label-tertiary,#8A8D99)}`,
  String.raw`.dsh-pp-search svg{flex:0 0 auto;width:14px;height:14px}`,
  String.raw`.dsh-pp-search input{flex:1 1 auto;min-width:0;border:0;outline:0;background:transparent;color:var(--dsw-alias-label-primary,#2B2D38);font:inherit;font-size:13px}`,
  String.raw`.dsh-pp-list{flex:1 1 auto;min-height:0;overflow:auto;overscroll-behavior:contain;padding:2px}`,
  String.raw`.dsh-pp-list::-webkit-scrollbar{width:8px}`,
  String.raw`.dsh-pp-list::-webkit-scrollbar-thumb{background:rgba(128,128,140,.28);border-radius:8px}`,
  String.raw`.dsh-pp-group{display:flex;align-items:center;gap:8px;padding:8px 8px 4px;font-size:11px;font-weight:600;letter-spacing:.3px;color:var(--dsw-alias-label-tertiary,#8A8D99)}`,
  String.raw`.dsh-pp-group::after{content:"";flex:1 1 auto;height:1px;background:var(--dsw-alias-border-l3,rgba(120,120,130,.18))}`,
  String.raw`.dsh-pp-item{display:flex;align-items:center;gap:10px;width:100%;padding:6px 8px;border:0;border-radius:10px;background:transparent;color:var(--dsw-alias-label-primary,#2B2D38);font:inherit;font-size:13px;text-align:left;cursor:pointer;box-sizing:border-box}`,
  String.raw`.dsh-pp-item:hover,.dsh-pp-item[data-active="1"]{background:var(--dsw-alias-interactive-bg-hover,rgba(0,0,0,.055))}`,
  String.raw`.dsh-pp-item[aria-selected="true"]{background:var(--dsw-alias-state-business-tertiary,rgba(255,106,43,.12));box-shadow:inset 0 0 0 1px rgba(255,106,43,.32)}`,
  String.raw`.dsh-pp-check{margin-left:auto;flex:0 0 auto;display:inline-flex;color:var(--dsw-alias-state-business-primary,#FF6A2B);opacity:0}`,
  String.raw`.dsh-pp-item[aria-selected="true"] .dsh-pp-check{opacity:1}`,
  String.raw`.dsh-pp-empty{padding:18px 10px;text-align:center;font-size:12px;color:var(--dsw-alias-label-tertiary,#8A8D99)}`,
].join(String.fromCharCode(10));
var LUMINEX_CSS = __LUMINEX_CSS__;
var luminexRuntime = {
  /*__BLOCK_THEME_RUNTIME__*/
};

// ---------------------------------------------------------------------------
// Error boundary so one failing feature can never blank the whole app.
// ---------------------------------------------------------------------------
class HarnessErrorBoundary extends react.Component {
  constructor(props) {
    super(props);
    this.state = { failed: false };
  }
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(err) {
    harnessLog("boundary:" + (this.props.name || "component"), err); console.error("[dsh-harness] " + (this.props.name || "component") + " failed:", err);
  }
  render() {
    if (this.state.failed) return null;
    return this.props.children;
  }
}

// ---------------------------------------------------------------------------
// Service-face shims. Faces are introspected at first boot (see __dshSvcInfo).
// ---------------------------------------------------------------------------
var FLAGS = (function () {
  try {
    return JSON.parse(window.localStorage.getItem("dsh_harness_flags") || "{}");
  } catch (_e) {
    return {};
  }
})();
var svc = {};
var svcInfo = {};
function captureServices(ctx) {
  svc.ctx = ctx;
  try {
    svcInfo.slots = ctx.slots ? Object.keys(ctx.slots) : null;
    svcInfo.sessions = svc.sessions ? Object.keys(svc.sessions) : null;
    svcInfo.uiWorkspace = svc.uiWorkspace ? Object.keys(svc.uiWorkspace) : null;
    svcInfo.layout = svc.layout ? Object.keys(svc.layout) : null;
    globalThis.__dshSvcInfo = svcInfo;
    globalThis.__dshSvcFaces = svc;
  } catch (_e) {}
}
globalThis.__dshHarnessLog = [];
window.addEventListener("error", function (e) {
  try { globalThis.__dshHarnessLog.push("window-error: " + String(e.message).slice(0, 200) + " @ " + String(e.filename||"").slice(-40) + ":" + (e.lineno||0)); } catch (_e) {}
});
window.addEventListener("unhandledrejection", function (e) {
  try { globalThis.__dshHarnessLog.push("unhandled-rejection: " + String(e.reason && e.reason.message || e.reason).slice(0, 200)); } catch (_e) {}
});
function harnessLog(kind, err) {
  try {
    var entry = kind + ': ' + (err && err.stack ? String(err.stack).split(String.fromCharCode(10)).slice(0, 3).join(' | ') : String(err));
    globalThis.__dshHarnessLog.push(entry);
    try {
      var stored = [];
      try { stored = JSON.parse(sessionStorage.getItem('dsh_harness_log') || '[]'); } catch (_e2) {}
      stored.push(entry);
      if (stored.length > 24) stored = stored.slice(-24);
      sessionStorage.setItem('dsh_harness_log', JSON.stringify(stored));
    } catch (_e3) {}
  } catch (_e4) {}
}

function getSessionListSnapshot() {
  try {
    var list = svc.sessions && (svc.sessions.list || (svc.sessions.sessions && svc.sessions.sessions.list));
    return list && typeof list.getSnapshot === "function" ? list.getSnapshot() : null;
  } catch (_e) {
    return null;
  }
}

function serviceHook(getSnapshot, subscribe) {
  return function useServiceStore(selector, isEqual) {
    var getSel = function () {
      var snap = getSnapshot();
      return selector ? selector(snap) : snap;
    };
    var getServer = function () {
      try {
        return getSel();
      } catch (_e) {
        return void 0;
      }
    };
    return (0, react.useSyncExternalStore)(
      subscribe || function (cb) {
        return function () {};
      },
      getSel,
      getServer,
    );
  };
}

// Stable-ish panel info shim: the sidebar section only reads activePanelId,
// which we track through globalThis.__dshSelectMainPanel side effects.
var panelInfoStore = { listeners: new Set(), activePanelId: null };
function setPanelInfoActive(panelId) {
  if (panelInfoStore.activePanelId === panelId) return;
  panelInfoStore.activePanelId = panelId;
  for (var l of panelInfoStore.listeners) {
    try {
      l();
    } catch (_e) {}
  }
}
function usePanelInfo(selector) {
  var subscribe = function (cb) {
    panelInfoStore.listeners.add(cb);
    return function () {
      return panelInfoStore.listeners.delete(cb);
    };
  };
  var getSnapshot = function () {
    return panelInfoStore.activePanelId;
  };
  var active = (0, react.useSyncExternalStore)(subscribe, getSnapshot, getSnapshot);
  var info = { activePanelId: active };
  return typeof selector === "function" ? selector(info) : info;
}

// Legacy globals the ported blocks rely on.
globalThis.__dshSelectMainPanel = function (panelId) {
  setPanelInfoActive(panelId);
  try {
    if (svc.layout && typeof svc.layout.selectPanel === "function") svc.layout.selectPanel(panelId);
    if (svc.uiWorkspace && typeof svc.uiWorkspace.selectPanel === "function") svc.uiWorkspace.selectPanel(panelId);
  } catch (_e) {}
};
globalThis.__dshCreateNewTab = function (_opt, opts) {
  var helpers = resolveWorkspaceHelpers(svc.ctx || {});
  var requestedWsId = opts && opts.workspaceId;
  var matchedWs = requestedWsId && helpers.workspaces.find(function (w) { return w && w.workspaceId === requestedWsId; });
  var liveFirstWs = helpers.workspaces.find(function (w) { return w && w.workspaceId && w.workspaceId !== "default-workspace"; });
  var wsId = (matchedWs && matchedWs.workspaceId) || (liveFirstWs && liveFirstWs.workspaceId) || requestedWsId || void 0;
  var tabStore = getDshBrowserTabsStore();
  var gStore = globalThis.__dshGroupHubStore;
  if (!(opts && opts.roomId) && gStore && typeof gStore.leaveGroupRoom === "function") {
    gStore.leaveGroupRoom();
  }
  var archivedSet = new Set((helpers.wsStore && helpers.wsStore.getSnapshot && (helpers.wsStore.getSnapshot().archivedSessionIds || [])) || []);
  for (var wi = 0; wi < helpers.workspaces.length; wi++) {
    var w = helpers.workspaces[wi];
    var sids = Array.isArray(w && w.sessionIds) ? w.sessionIds.slice().reverse() : [];
    for (var si = 0; si < sids.length; si++) {
      var sid = sids[si];
      if (sid && !archivedSet.has(sid) && !tabStore.closedIds.has(sid) && !tabStore.order.includes(sid)) {
        tabStore.order.push(sid);
      }
    }
  }
  tabStore.noTabsHomeMode = false;
  tabStore.homeStandbySessionId = void 0;
  tabStore.awaitingStandbySession = false;
  var optKey = "__opt_tab_" + ++tabStore.seq;
  var prevIds = new Set(helpers.list.ids || []);
  tabStore.optimisticTabs.set(optKey, {
    id: optKey,
    workspaceId: wsId,
    roomId: opts && opts.roomId,
    title: (opts && opts.title) || "新会话",
    knownIds: prevIds,
  });
  if (opts && opts.title) tabStore.customTitles.set(optKey, opts.title);
  if (opts && opts.roomId) {
    var roomTabId = "__room__:" + opts.roomId;
    tabStore.closedIds.delete(roomTabId);
    if (!tabStore.order.includes(roomTabId)) tabStore.order.push(roomTabId);
    if (gStore && typeof gStore.bindSessionToRoom === "function") {
      gStore.bindSessionToRoom(optKey, opts.roomId);
    }
  } else {
    // New conversations go to the front of the strip — and, since the sidebar
    // list mirrors tab order, to the top of the sidebar — so the new tab and
    // its sidebar row appear together in the same position right away.
    if (!tabStore.order.includes(optKey)) tabStore.order.unshift(optKey);
  }
  tabStore.optimisticActiveId = optKey;
  tabStore.emit(true);
  globalThis.__dshSelectMainPanel(null);
  var uw = svc.uiWorkspace || {};
  var created = null;
  try {
    created = uw.startSession(wsId, {
      ...(opts && opts.agentPreset ? { agentPreset: opts.agentPreset } : {}),
      reuseBlank: false,
      __fromCreateNewTab: true,
    });
  } catch (e) {
    harnessLog("createNewTab.startSession", e);
  }
  var resolved = false;
  var unsubSess = null;
  var unsubSel = null;
  var timer = null;
  function cleanupOptKey() {
    if (tabStore.optimisticTabs.has(optKey)) tabStore.optimisticTabs.delete(optKey);
    var oi = tabStore.order.indexOf(optKey);
    if (oi !== -1) tabStore.order.splice(oi, 1);
    if (tabStore.optimisticActiveId === optKey) tabStore.optimisticActiveId = void 0;
  }
  function cleanupResolve() {
    if (timer) { clearInterval(timer); timer = null; }
    try { if (typeof unsubSess === "function") unsubSess(); } catch (_e) {}
    try { if (typeof unsubSel === "function") unsubSel(); } catch (_e) {}
    unsubSess = null;
    unsubSel = null;
  }
  function tryResolveNewTab() {
    if (resolved) return true;
    try {
      var snap = uw.sessions && uw.sessions.list && uw.sessions.list.getSnapshot();
      var ids = (snap && snap.ids) || [];
      var claimed = tabStore.claimedOptSessions || (tabStore.claimedOptSessions = new Set());
      var newId = ids.find(function (id) { return !prevIds.has(id) && !claimed.has(id); }) || null;
      var selId = "";
      try { selId = uw.selection.getSnapshot().sessionId || ""; } catch (_e) {}
      if (!newId && selId && !prevIds.has(selId) && !claimed.has(selId)) newId = selId;
      if (newId) {
        resolved = true;
        claimed.add(newId);
        cleanupResolve();
        if (opts && opts.roomId && tabStore.closedIds.has("__room__:" + opts.roomId)) {
          cleanupOptKey();
          tabStore.closedIds.add(newId);
          try {
            if (uw.workspaces && typeof uw.workspaces.archiveSession === "function") {
              uw.workspaces.archiveSession(newId).catch(function () {});
            }
          } catch (_e) {}
          tabStore.emit(true);
          return true;
        }
        var userStillAwaiting = tabStore.optimisticActiveId === optKey;
        if (opts && opts.roomId && gStore && typeof gStore.bindSessionToRoom === "function") {
          gStore.bindSessionToRoom(newId, opts.roomId);
        }
        tabStore.resolveOptimisticTab(newId, optKey);
        if (opts && opts.roomId) {
          var rawIdx = tabStore.order.indexOf(newId);
          if (rawIdx !== -1) tabStore.order.splice(rawIdx, 1);
        }
        if (opts && opts.title) tabStore.setCustomTitle(newId, opts.title);
        if (userStillAwaiting) {
          tabStore.activeSessionId = newId;
          globalThis.__dshActiveSessionId = newId;
          globalThis.__dshMainRetainedSessionId = newId;
          globalThis.__dshSelectMainPanel(null);
          if (selId !== newId) {
            try { uw.openSession(newId); } catch (_e) {}
          }
        }
        tabStore.emit(true);
        return true;
      }
    } catch (_e) {}
    return false;
  }
  if (!tryResolveNewTab()) {
    try {
      if (uw.sessions && uw.sessions.list && typeof uw.sessions.list.subscribe === "function") {
        unsubSess = uw.sessions.list.subscribe(tryResolveNewTab);
      }
      if (uw.selection && typeof uw.selection.subscribe === "function") {
        unsubSel = uw.selection.subscribe(tryResolveNewTab);
      }
    } catch (_e) {}
    var attempts = 0;
    timer = setInterval(function () {
      attempts += 1;
      if (tryResolveNewTab()) return;
      if (attempts > 80) {
        cleanupResolve();
        cleanupOptKey();
        tabStore.emit(true);
      }
    }, 40);
  }
  return created;
};

function resolveWorkspaceHelpers(ctx) {
  var uw = svc.uiWorkspace || {};
  var wsStore = uw.workspaces && uw.workspaces.list;
  var sessStore = uw.sessions && uw.sessions.list;
  var wsSnap = wsStore && typeof wsStore.getSnapshot === "function" ? wsStore.getSnapshot() : null;
  var workspaces = (wsSnap && Array.isArray(wsSnap.items) && wsSnap.items.length)
    ? wsSnap.items
    : [{ workspaceId: "default-workspace" }];
  var byId = {};
  var ids = [];
  var sessSnap = sessStore && typeof sessStore.getSnapshot === "function" ? sessStore.getSnapshot() : null;
  if (sessSnap) {
    byId = sessSnap.byId || {};
    ids = sessSnap.ids || [];
  }
  var startSession = function (workspaceId, options) {
    try {
      if (typeof uw.startSession === "function") return uw.startSession(workspaceId, options);
    } catch (e) {
      harnessLog("startSession", e);
    }
  };
  var open = function (sessionId) {
    try {
      // Upstream switches the main conversation via uiWorkspace.openSession
      // (replaceMain → reveal). selection.set is a replace-mode store write and
      // does not drive the conversation panel — tabs must mirror the sidebar.
      if (typeof uw.openSession === "function") return uw.openSession(sessionId);
      var sel = uw.selection;
      if (sel && typeof sel.set === "function") return sel.set({ sessionId: sessionId });
      if (sel && typeof sel.update === "function") return sel.update(function () { return { sessionId: sessionId }; });
    } catch (e) {
      harnessLog("open session", e);
    }
  };
  return {
    workspaces: workspaces,
    startSession: startSession,
    open: open,
    list: { byId: byId, ids: ids },
    wsStore: wsStore,
    sessStore: sessStore,
  };
}

// ---------------------------------------------------------------------------
// Brand policy: hide the official sidebar brand (logo + wordmark). Replaces
// the legacy brand-official client.js patch — the official brand module
// renders into the `sidebar.brand.mark` / `sidebar.brand.name` slots whose
// CSS-module classes keep stable semantic suffixes (`<hash>_brandMark`),
// so suffix attribute selectors are upgrade-proof and touch no official file.
// ---------------------------------------------------------------------------
function mountBrandPolicy() {
  if (typeof document === "undefined" || !document.head) return;
  var styleId = "dsh-harness-brand-css";
  if (!document.getElementById(styleId)) {
    var style = document.createElement("style");
    style.id = styleId;
    style.textContent = [
      '[class$="_brandMark"], [class$="_brandName"], [class$="_railMark"] { display: none !important; }'
    ].join(String.fromCharCode(10));
    document.head.appendChild(style);
  }
}

// ---------------------------------------------------------------------------
// Theme: CSS + runtime (tooltips, submode tokens, corner widget).
// ---------------------------------------------------------------------------
var THEME_STORAGE_KEY = "dsh_harness_theme_id";
function mountLuminexTheme() {
  globalThis.__dshHarnessCornerWidget = true;
  if (typeof document === "undefined" || !document.body) return;
  var styleId = "dsh-harness-luminex-css";
  if (!document.getElementById(styleId)) {
    var style = document.createElement("style");
    style.id = styleId;
    style.textContent = LUMINEX_CSS + CSS_EXTRA;
    document.head.appendChild(style);
  }
  var saved = ""; // 默认官方 stock 主题（2026-12-15 用户要求浅/深色回归默认值）
  try {
    var choiceRaw = window.localStorage.getItem("dsh_harness_theme_choice");
    if (choiceRaw) {
      var choice = JSON.parse(choiceRaw);
      if (choice && choice.mode === "stock") saved = "";
      else if (choice && choice.id) saved = choice.id;
    }
  } catch (_e) {}
  if (document.body) {
    if (saved) {
      document.body.removeAttribute("data-dsh-stock-mode");
      try {
        luminexRuntime.syncDshLuminexBackground(saved);
      } catch (e) {
        harnessLog("[dsh-harness] kind", e); console.error("[dsh-harness] luminex runtime:", e);
      }
    } else {
      document.body.setAttribute("data-dsh-stock-mode", "1");
      document.body.removeAttribute("data-dsh-theme-id");
    }
  }
}

// ---------------------------------------------------------------------------
// Generic MutationObserver portal: mounts a React node once the anchor shows
// up in the DOM, re-mounts if it gets detached by re-renders.
// ---------------------------------------------------------------------------
// Direct, instant session switching — keep hook signature as a zero-reflow no-op.
globalThis.__dshTriggerSessionTransition = function () {};

var activePortals = [];
// 模块级运行期资源登记（interval/observer/host/root）：插件热重载（服务重启改写
// artifact → 前端 graph sync → replace）创建全新模块作用域，旧作用域的定时器、
// 观察器和 portal DOM 无人清理——每重载一次就叠一份（横排三份标签条的根因）。
// apply() 入口先 dispose 上一代，再开始本代。
function glueRuntimeFresh() {
  // 代数计数器：每次 apply（页面首载或热重载重执行）+1，供诊断确认热重载真实发生
  try { globalThis.__dshGlueGen = (globalThis.__dshGlueGen || 0) + 1; } catch (_e) {}
  return { gen: globalThis.__dshGlueGen, intervals: [], observers: [], portals: {} };
}
if (!globalThis.__dshGlueRuntime) globalThis.__dshGlueRuntime = glueRuntimeFresh();
function glueRuntimeRegister(kind, handle) {
  var rt = globalThis.__dshGlueRuntime;
  if (!rt) return;
  rt[kind].push(handle);
}
function glueRuntimeDisposePrevious() {
  var rt = globalThis.__dshGlueRuntime;
  if (!rt) return;
  for (var i = 0; i < rt.intervals.length; i++) {
    try { clearInterval(rt.intervals[i]); } catch (_e) {}
  }
  for (var j = 0; j < rt.observers.length; j++) {
    try { rt.observers[j].disconnect(); } catch (_e) {}
  }
  for (var name in rt.portals) {
    try { rt.portals[name].dispose(); } catch (_e) {}
  }
  try {
    document.querySelectorAll('[data-dsh-harness-portal]').forEach(function (el) { el.remove(); });
  } catch (_e) {}
  globalThis.__dshGlueRuntime = glueRuntimeFresh();
}
// 跨模块重载的 portal 清理登记：插件热重载（服务重启改写 artifact → artifactRevision
// 变化 → dsh-client-modules 重新加载本文件）会创建全新的模块作用域，旧的
// host/reactRoot 引用随之丢失而 DOM 残留——每重载一次就在 anchor 里叠一份
// tabs-bar（用户窗口横排三份标签条的根因）。全局登记让新作用域能卸载旧 root。
function portalMount(options) {
  var host = null;
  var reactRoot = null;
  function insertHost(anchor, el) {
    if (options.anchorIndex === "append") anchor.appendChild(el);
    else if (typeof options.anchorIndex === "number") {
      var ref = anchor.children[Math.min(options.anchorIndex, anchor.children.length)];
      anchor.insertBefore(el, ref || null);
    } else anchor.appendChild(el);
  }
  function tryMount() {
    if (host && host.isConnected && host.parentElement && host.parentElement.isConnected) return true;
    var anchor = options.findAnchor();
    if (!anchor) return false;
    if (host && host.isConnected && host.parentElement === anchor) return true;
    if (options.preserveRoot && host && reactRoot) {
      insertHost(anchor, host);
      return true;
    }
    unmount();
    // 新建前按名字清场：任何散落的同名旧 host（上一代残留、异常路径残留），
    // 否则 anchor（flex 横排容器）里旧新 bar 并排叠加。
    try {
      document.querySelectorAll('[data-dsh-harness-portal="' + options.name + '"]').forEach(function (el) {
        if (el !== host) el.remove();
      });
    } catch (_e) {}
    host = document.createElement(options.hostTag || "div");
    host.setAttribute("data-dsh-harness-portal", options.name);
    insertHost(anchor, host);
    reactRoot = react_dom.createRoot(host);
    if (globalThis.__dshGlueRuntime) {
      globalThis.__dshGlueRuntime.portals[options.name] = {
        dispose: function () {
          try { if (reactRoot) reactRoot.unmount(); } catch (_e) {}
        },
      };
    }
    reactRoot.render(
      react.createElement(HarnessErrorBoundary, { name: options.name }, options.render()),
    );
    return true;
  }
  function unmount() {
    try {
      if (reactRoot) reactRoot.unmount();
    } catch (_e) {}
    try {
      if (host && host.isConnected) host.remove();
    } catch (_e) {}
    try {
      var rt = globalThis.__dshGlueRuntime;
      if (rt && rt.portals && rt.portals[options.name] && reactRoot && rt.portals[options.name].dispose === null) delete rt.portals[options.name];
    } catch (_e) {}
    reactRoot = null;
    host = null;
  }
  var scheduled = false;
  var observer = new MutationObserver(function () {
    if (host && host.isConnected && host.parentElement && host.parentElement.isConnected) return;
    // Debounce to the next frame; re-render storms must not thrash portals.
    if (scheduled) return;
    scheduled = true;
    requestAnimationFrame(function () {
      scheduled = false;
      tryMount();
    });
  });
  function start() {
    glueRuntimeRegister('intervals', setInterval(function () {
      try {
        if (!host || !host.isConnected) tryMount();
      } catch (_e) {}
    }, 100));
    if (document.body) {
      tryMount();
      glueRuntimeRegister('observers', observer);
      observer.observe(document.body, { childList: true, subtree: true });
    } else {
      document.addEventListener("DOMContentLoaded", function () {
        tryMount();
        observer.observe(document.body, { childList: true, subtree: true });
      });
    }
    activePortals.push({ stop: unmount, name: options.name });
  }
  start();
}

// ---------------------------------------------------------------------------
// Sidebar groups section is rendered by the workspace SessionTree patch
// (src/utils/dsh-client-patches.ts, workspaceGroupsSectionCode) so it lands inside
// the AnimatedRows list with proper rowKeys/animation. An earlier portal copy in
// this glue was a duplicate that also crashed on the primitives alias
// (`_dsh…_primitives_client` is not declared in this bundle scope), leaving an empty
// host behind. Rendering stays with the patch; this glue keeps only the shared
// store factory, the folder drag hook and the tabs/hub parts.
// ---------------------------------------------------------------------------

// ---------------------------------------------------------------------------
// Browser task tabs bar portal (above the conversation header).
// ---------------------------------------------------------------------------
// ---------------------------------------------------------------------------
// Room tab close confirmation: closing a room tab deletes the whole group on
// the server (removeRoomOptimistic → DELETE /rooms/:id). An accidental × click
// must not wipe a group, so gate it behind an explicit in-app dialog
// (Esc / backdrop / 取消 abort; 删除群组 proceeds). 2026-12-15 用户要求。
// ---------------------------------------------------------------------------
function showRoomCloseConfirm(roomName, onConfirm) {
  if (typeof document === "undefined" || !document.body) { onConfirm(); return; }
  try {
    document.querySelectorAll('[data-dsh-room-confirm="1"]').forEach(function (el) { el.remove(); });
  } catch (_e) {}
  var wrap = document.createElement("div");
  wrap.setAttribute("data-dsh-room-confirm", "1");
  wrap.style.cssText = "position:fixed;inset:0;z-index:2147483000;background:rgba(15,18,22,.45);display:flex;align-items:center;justify-content:center;";
  var card = document.createElement("div");
  card.style.cssText = "background:var(--dsw-alias-bg-1,#ffffff);color:var(--dsw-alias-text-1,#21313d);border-radius:14px;padding:20px 22px;width:min(400px,86vw);box-shadow:0 16px 48px rgba(0,0,0,.28);font-size:14px;line-height:1.65;";
  var title = document.createElement("div");
  title.style.cssText = "font-weight:600;font-size:15px;margin-bottom:6px;";
  title.textContent = "删除群组「" + roomName + "」？";
  var desc = document.createElement("div");
  desc.style.cssText = "opacity:.72;margin-bottom:18px;";
  desc.textContent = "关闭房间标签会永久删除该协同群（含其消息记录），此操作不可撤销。";
  var btnRow = document.createElement("div");
  btnRow.style.cssText = "display:flex;gap:10px;justify-content:flex-end;";
  var cancelBtn = document.createElement("button");
  cancelBtn.type = "button";
  cancelBtn.textContent = "取消";
  cancelBtn.style.cssText = "padding:7px 18px;border-radius:9px;border:1px solid rgba(127,127,127,.4);background:transparent;color:inherit;cursor:pointer;font-size:13px;";
  var delBtn = document.createElement("button");
  delBtn.type = "button";
  delBtn.textContent = "删除群组";
  delBtn.style.cssText = "padding:7px 18px;border-radius:9px;border:none;background:#e5484d;color:#fff;cursor:pointer;font-size:13px;font-weight:600;";
  var close = function () {
    try { document.removeEventListener("keydown", onKey, true); } catch (_e) {}
    try { wrap.remove(); } catch (_e) {}
  };
  var onKey = function (e) {
    if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); close(); }
  };
  cancelBtn.addEventListener("click", close);
  wrap.addEventListener("click", function (e) { if (e.target === wrap) close(); });
  delBtn.addEventListener("click", function () { close(); onConfirm(); });
  document.addEventListener("keydown", onKey, true);
  btnRow.appendChild(cancelBtn);
  btnRow.appendChild(delBtn);
  card.appendChild(title);
  card.appendChild(desc);
  card.appendChild(btnRow);
  wrap.appendChild(card);
  document.body.appendChild(wrap);
  try { cancelBtn.focus(); } catch (_e) {}
}

function mountTabsBar(ctx) {
  if (!globalThis.__dshBrowserTabsStore) getDshBrowserTabsStore();
  var helpers = resolveWorkspaceHelpers(ctx);
  var sessStoreRef = function () {
    var uw = svc.uiWorkspace || {};
    return (uw.sessions && uw.sessions.list) || null;
  };
  var wsStoreRef = function () {
    var uw = svc.uiWorkspace || {};
    return (uw.workspaces && uw.workspaces.list) || null;
  };
  var storeSubscribe = function (ref) {
    return function (cb) {
      var unsub = null;
      var poll = null;
      if (typeof glueRuntimeRegister === 'function') { /* poll 由 attach 成功后自行 clearInterval，登记防泄漏 */ }
      var attach = function () {
        try {
          var st = ref();
          if (st && typeof st.subscribe === "function") {
            if (poll) { clearInterval(poll); poll = null; }
            unsub = st.subscribe(cb);
            cb();
            return true;
          }
        } catch (_e) {}
        return false;
      };
      if (!attach()) {
        poll = setInterval(attach, 50);
      }
      return function () {
        if (poll) { clearInterval(poll); poll = null; }
        try { if (typeof unsub === "function") unsub(); } catch (_e) {}
      };
    };
  };
  var EMPTY_SESSIONS = { byId: {}, ids: [] };
  var EMPTY_WORKSPACES = { items: [], archivedSessionIds: [] };
  var useSessions = serviceHook(function () {
    try {
      var st = sessStoreRef();
      var snap = st && st.getSnapshot();
      return snap || EMPTY_SESSIONS;
    } catch (_e) { return EMPTY_SESSIONS; }
  }, storeSubscribe(sessStoreRef));
  var useWorkspaces = serviceHook(function () {
    try {
      var st = wsStoreRef();
      var snap = st && st.getSnapshot();
      return snap || EMPTY_WORKSPACES;
    } catch (_e) { return EMPTY_WORKSPACES; }
  }, storeSubscribe(wsStoreRef));
  portalMount({
    name: "tabs-bar",
    hostTag: "div",
    preserveRoot: true,
    render: function () {
      var openById = function (sessionId) {
        try {
          if (!sessionId) return;
          var tabStore = getDshBrowserTabsStore();
          var gStore = globalThis.__dshGroupHubStore || (typeof getDshGroupHubStore === "function" ? getDshGroupHubStore() : null);
          if (typeof sessionId === "string" && sessionId.indexOf("__room__:") === 0) {
            var targetRoomId = sessionId.slice("__room__:".length);
            if (targetRoomId && gStore && typeof gStore.enterGroupRoom === "function") {
              var liveHelpersForRoom = resolveWorkspaceHelpers(ctx);
              gStore.enterGroupRoom(targetRoomId, liveHelpersForRoom);
            }
            return;
          }
          var uw = svc.uiWorkspace || {};
          var sessSnap = uw.sessions && uw.sessions.list && uw.sessions.list.getSnapshot && uw.sessions.list.getSnapshot();
          if (sessSnap && sessSnap.byId && !sessSnap.byId[sessionId]) {
            var staleIdx = tabStore.order.indexOf(sessionId);
            if (staleIdx !== -1) tabStore.order.splice(staleIdx, 1);
            tabStore.emit(true);
            return;
          }
          var currentSel = uw.selection && uw.selection.getSnapshot && uw.selection.getSnapshot();
          var prevId = (currentSel && currentSel.sessionId) || tabStore.activeSessionId || globalThis.__dshActiveSessionId;
          tabStore.noTabsHomeMode = false;
          tabStore.optimisticActiveId = void 0;
          tabStore.closedIds.delete(sessionId);
          tabStore.activeSessionId = sessionId;
          globalThis.__dshActiveSessionId = sessionId;
          globalThis.__dshMainRetainedSessionId = sessionId;
          if (prevId && prevId !== sessionId && typeof globalThis.__dshTriggerSessionTransition === "function") {
            globalThis.__dshTriggerSessionTransition(prevId, sessionId, "tabs");
          }
          tabStore.emit(true);
          if (gStore && typeof gStore.syncActiveTabSession === "function") {
            gStore.syncActiveTabSession(sessionId);
          }
          if (typeof globalThis.__dshSelectMainPanel === "function") {
            globalThis.__dshSelectMainPanel(null);
          }
          if (typeof uw.openSession === "function") return uw.openSession(sessionId);
          var sel = uw.selection;
          if (sel && typeof sel.set === "function") return sel.set({ sessionId: sessionId });
          if (sel && typeof sel.update === "function") return sel.update(function () { return { sessionId: sessionId }; });
        } catch (e) {
          harnessLog("open session", e);
        }
      };
      var closeTabFnRaw = function (id, currentTabIds, activeSessionId) {
        var tabStore = getDshBrowserTabsStore();
        var gStore = globalThis.__dshGroupHubStore;
        var uw = svc.uiWorkspace || {};
        var isRoomTab = typeof id === "string" && id.indexOf("__room__:") === 0;
        var roomId = isRoomTab ? id.slice("__room__:".length) : null;
        var isOptTab = typeof id === "string" && id.indexOf("__opt_tab_") === 0;
        var list = Array.isArray(currentTabIds) ? currentTabIds.slice() : tabStore.order.slice();
        var isActive = isRoomTab
          ? Boolean((gStore && gStore.activeRoomMode && gStore.activeRoomId === roomId) || id === activeSessionId)
          : id === (activeSessionId || tabStore.activeSessionId || globalThis.__dshMainRetainedSessionId || "");
        var boundSid = isRoomTab && roomId && gStore && gStore.roomSessionMap ? gStore.roomSessionMap[roomId] : null;
        tabStore.closedIds.add(id);
        if (isRoomTab && roomId) {
          tabStore.optimisticTabs.forEach(function (meta, optKey) {
            if (meta && meta.roomId === roomId) {
              tabStore.optimisticTabs.delete(optKey);
              if (tabStore.optimisticActiveId === optKey) tabStore.optimisticActiveId = void 0;
            }
          });
          if (boundSid) {
            tabStore.closedIds.add(boundSid);
            if (String(boundSid).indexOf("__opt_tab_") !== 0) {
              try {
                if (uw.workspaces && typeof uw.workspaces.archiveSession === "function") {
                  uw.workspaces.archiveSession(boundSid).catch(function () {});
                }
              } catch (_e) {}
            }
          }
          if (gStore && typeof gStore.removeRoomOptimistic === "function") {
            gStore.removeRoomOptimistic(roomId);
          } else if (boundSid && gStore && typeof gStore.unbindSession === "function") {
            gStore.unbindSession(boundSid);
          }
        } else {
          if (gStore && typeof gStore.unbindSession === "function") {
            gStore.unbindSession(id);
          }
          if (!isOptTab && id) {
            try {
              if (uw.workspaces && typeof uw.workspaces.archiveSession === "function") {
                uw.workspaces.archiveSession(id).catch(function () {});
              }
            } catch (_e) {}
          }
        }
        if (tabStore.optimisticTabs.has(id)) {
          tabStore.optimisticTabs.delete(id);
          if (tabStore.optimisticActiveId === id) tabStore.optimisticActiveId = void 0;
        }
        var oi = tabStore.order.indexOf(id);
        if (oi !== -1) tabStore.order.splice(oi, 1);
        var remaining = list.filter(function (t) {
          return t !== id && !tabStore.closedIds.has(t) && String(t).indexOf("__opt_tab_") !== 0;
        });
        if (isActive) {
          if (isRoomTab && gStore && typeof gStore.leaveGroupRoom === "function") {
            gStore.leaveGroupRoom();
          }
          if (remaining.length > 0) {
            var closedIdx = list.indexOf(id);
            var pick = remaining[Math.max(0, Math.min(closedIdx === -1 ? remaining.length - 1 : closedIdx, remaining.length - 1))];
            try { openById(pick); } catch (e) { harnessLog("closeTab.open", e); }
          } else {
            tabStore.noTabsHomeMode = true;
            tabStore.activeSessionId = "";
            tabStore.optimisticActiveId = void 0;
            globalThis.__dshActiveSessionId = void 0;
            globalThis.__dshMainRetainedSessionId = void 0;
            try {
              if (typeof uw.clearMain === "function") uw.clearMain();
            } catch (e) { harnessLog("closeTab.clearMain", e); }
          }
        }
        tabStore.emit(true);
      };
      // 房间标签的关闭先过确认弹层：× 一点就服务端删房间太危险（2026-12-15 用户要求）
      var closeTabFn = function (id, currentTabIds, activeSessionId) {
        var isRoomTabId = typeof id === "string" && id.indexOf("__room__:") === 0;
        if (!isRoomTabId) return closeTabFnRaw(id, currentTabIds, activeSessionId);
        var roomIdForConfirm = id.slice("__room__:".length);
        var gStoreC = globalThis.__dshGroupHubStore || (typeof getDshGroupHubStore === "function" ? getDshGroupHubStore() : null);
        var roomRow = ((gStoreC && gStoreC.rooms) || []).find(function (r) { return r && r.id === roomIdForConfirm; });
        showRoomCloseConfirm((roomRow && roomRow.name) || "该协同群", function () {
          closeTabFnRaw(id, currentTabIds, activeSessionId);
        });
      };
      globalThis.__dshCloseTab = closeTabFn;
      return react.createElement(BrowserTaskTabsBar, {
        sessionId: void 0,
        useSessions: useSessions,
        useWorkspaces: useWorkspaces,
        open: openById,
        createNewTab: function (opt, opts) {
          return globalThis.__dshCreateNewTab(opt, opts);
        },
        closeTab: closeTabFn,
        renameTab: function (id, title) {
          var trimmed = (title || "").trim();
          if (!trimmed) return;
          var tabStore = getDshBrowserTabsStore();
          tabStore.setCustomTitle(id, trimmed);
          if (tabStore.optimisticTabs.has(id)) return;
          try {
            var sess = (svc.uiWorkspace && svc.uiWorkspace.sessions) || svc.sessions;
            if (sess && typeof sess.using === "function") {
              sess.using(id, { source: "workspaceOperation" }, function (reference) {
                return reference.binding.session.rename(trimmed);
              }).catch(function () {});
            }
          } catch (_e) {}
        },
        tWorkspace: function (k) {
          try {
            if (svc.locale && typeof svc.locale.bind === "function") {
              var v = svc.locale.bind("workspace")(k);
              if (v && v !== k) return v;
            }
          } catch (_e) {}
          if (k === "session.new") return "新会话";
          if (k === "workspace.defaultName") return "默认工作区";
          return k;
        },
      });
    },
    findAnchor: function () {
      // App-level top bar: the session tab strip is the ONLY thing in it. It sits
      // at <body> level — outside the conversation header — so the header renders
      // the upstream title row + view pills and the native window buttons keep
      // their reserved top-right corner without overlapping any control.
      if (!document.body) return null;
      var existing = document.querySelector('body > [data-dsh-harness-tabs-anchor="1"]');
      if (existing) {
        syncTabBarLeft(existing);
        return existing;
      }
      // Drop the legacy in-header anchor from older builds.
      var stale = document.querySelector('header > [data-dsh-harness-tabs-anchor="1"]');
      if (stale && stale.parentNode) stale.parentNode.removeChild(stale);
      var bar = document.createElement("div");
      bar.setAttribute("data-dsh-harness-tabs-anchor", "1");
      document.body.appendChild(bar);
      syncTabBarLeft(bar);
      return bar;
    },
  });
}

// The title strip starts at the sidebar's right edge (its left part belongs to
// the sidebar's own logo/new-session row), so its inset follows the live column
// width — sidebar resize and collapse both move it.
var tabBarLeftObserver = null;
function syncTabBarLeft(bar) {
  var side = document.querySelector(".pI_x6G_sidebarCol");
  if (!side) {
    // Layout not mounted yet: retry briefly instead of pinning left:0 forever.
    if (!bar.__dshTabBarRetry) {
      bar.__dshTabBarRetry = setInterval(function () {
        if (syncTabBarLeft(bar)) {
          clearInterval(bar.__dshTabBarRetry);
          bar.__dshTabBarRetry = 0;
        }
      }, 200);
      setTimeout(function () {
        if (bar.__dshTabBarRetry) {
          clearInterval(bar.__dshTabBarRetry);
          bar.__dshTabBarRetry = 0;
        }
      }, 20000);
    }
    return false;
  }
  var apply = function () {
    try {
      var w = Math.round(side.getBoundingClientRect().width);
      bar.style.setProperty("--dsh-tabbar-left", Math.max(0, w) + "px");
    } catch (_e) {}
  };
  apply();
  try {
    if (tabBarLeftObserver) tabBarLeftObserver.disconnect();
    if (typeof ResizeObserver === "function") {
      tabBarLeftObserver = new ResizeObserver(apply);
      glueRuntimeRegister('observers', tabBarLeftObserver);
      tabBarLeftObserver.observe(side);
    }
  } catch (_e) {}
  return true;
}

// ---------------------------------------------------------------------------
// Preset seat dock: mirror the conversation header's Agent preset label
// (标准模式 …) into the composer status row (轮数 / 缓存命中 / 上下文), same
// line, vertically aligned. The header original is hidden via CSS; this
// mirror reads it live so preset switches still update the dock copy.
// ---------------------------------------------------------------------------
function readPresetSeatSource() {
  var label = document.querySelector('.wSkVaW_headerActions .SVAs4q_label')
    || document.querySelector('[data-slot="conversation.session.header.actions"] span[title]');
  if (!label || !label.textContent || !label.textContent.trim()) return null;
  return {
    cls: label.className,
    text: label.textContent.trim(),
    title: label.getAttribute("title") || "",
    html: label.innerHTML,
  };
}

function PresetSeatMirror() {
  var state = react.useState(function () { return readPresetSeatSource(); });
  var current = state[0];
  var setSnapshot = state[1];
  react.useEffect(function () {
    var lastText = current ? current.text : null;
    var lastTitle = current ? current.title : null;
    var had = !!current;
    var timer = setInterval(function () {
      var snap = readPresetSeatSource();
      if (!snap) {
        if (had) {
          had = false;
          setSnapshot(null);
        }
        return;
      }
      if (snap.text !== lastText || snap.title !== lastTitle) {
        lastText = snap.text;
        lastTitle = snap.title;
        had = true;
        setSnapshot(snap);
      }
    }, 500);
    return function () { clearInterval(timer); };
  }, []);
  if (!current) return null;
  return react.createElement("span", {
    "data-dsh-preset-seat-mirror": "1",
    style: { display: "inline-flex", alignItems: "center", height: "100%", whiteSpace: "nowrap", flex: "0 0 auto" },
  }, react.createElement("span", {
    className: current.cls,
    title: current.title,
    dangerouslySetInnerHTML: { __html: current.html },
  }));
}

function mountPresetSeatDock() {
  portalMount({
    name: "preset-seat-dock",
    hostTag: "span",
    preserveRoot: true,
    render: function () {
      return react.createElement(PresetSeatMirror);
    },
    findAnchor: function () {
      var dock = document.querySelector('.uV2eYG_dock');
      if (!dock || !readPresetSeatSource()) return null;
      return dock;
    },
    anchorIndex: 0,
  });
}

// ---------------------------------------------------------------------------
// Group hub panel via the official main slot.
// ---------------------------------------------------------------------------
function registerGroupHubPanel(ctx) {
  if (typeof ctx.slots.inject !== "function") return;
  ctx.slots.inject("main", function () {
    // This key is also registered by patchScheduleGroupHubClient() in
    // src/utils/dsh-client-patches.ts, which injects the same entry into
    // dsh-client-ui-schedule at priority 0. A keyed slot rejects two entries
    // sharing (key, priority) and that throw fails the whole page-plugin sync
    // ("本页面的插件未能完成同步"). Register ours one notch lower so it
    // shadows the patched entry instead of colliding; the lowest priority renders.
    return ctx.slots.register(
      {
        name: "main",
        key: "dsh-group-hub",
        priority: -1,
        inject: function () { return {}; },
      },
      DshMultiAgentGroupHub,
    );
  });
}

// ---------------------------------------------------------------------------
// Conversation insets: group room bar (above the scroll body) + SSH telemetry
// drawer (below it) — the rc.1 mount points inside ConversationContent.
// ---------------------------------------------------------------------------
function useActiveSessionId() {
  var uw = svc.uiWorkspace || {};
  var sel = uw.selection;
  var subscribe = function (cb) {
    try { if (sel && typeof sel.subscribe === "function") return sel.subscribe(cb); } catch (_e) {}
    return function () {};
  };
  var getSnapshot = function () {
    try {
      var s = sel && sel.getSnapshot();
      return (s && s.sessionId) || "";
    } catch (_e) { return ""; }
  };
  return (0, react.useSyncExternalStore)(subscribe, getSnapshot, getSnapshot);
}

function GroupRoomBarHost() {
  var sessionId = useActiveSessionId();
  // A session switch remounts the conversation scroll body and animates the
  // stage: ask the inset geometry sync for a short settling burst (it no
  // longer polls every frame).
  react.useEffect(function () {
    if (typeof globalThis.__dshRequestInsetSync === 'function') globalThis.__dshRequestInsetSync(700);
  }, [sessionId]);
  // NOTE: no store subscriptions here on purpose — DshGroupRoomNativeBar
  // subscribes to the group-hub store itself, and a full bar re-render per
  // tab/hub emit (values were voided anyway) was pure jank on session switch.
  return react.createElement(DshGroupRoomNativeBar, { sessionId: sessionId || void 0 });
}

function SshDrawerHost() {
  var sessionId = useActiveSessionId();
  return react.createElement(SshServerTelemetryDrawer, { sessionId: sessionId || void 0 });
}

function mountConversationInsets(ctx) {
  // Overlay strategy: the hosts live on <body> (never inside the React tree —
  // foreign DOM nodes in React-managed containers crash reconciliation on
  // session switches). Their geometry is pinned to the conversation scroll body
  // event-driven: ResizeObserver on the scroll body and the bar, a style
  // observer on the scroll body, a settling burst requested by the session
  // hook (GroupRoomBarHost) after a switch, and a 1.5s safety-net tick. (The
  // former unconditional rAF loop was the app's only always-on frame callback:
  // it kept the compositor committing 60x/s at idle and forced a layout every
  // frame while streaming.)
  var barHost = document.createElement('div');
  barHost.setAttribute('data-dsh-harness-portal', 'group-room-bar');
  var drawerHost = document.createElement('div');
  drawerHost.setAttribute('data-dsh-harness-portal', 'ssh-drawer');
  var started = false;

  function ensureStarted() {
    if (started || typeof document === 'undefined' || !document.body) return;
    started = true;
    document.body.appendChild(barHost);
    document.body.appendChild(drawerHost);
    var barRoot = react_dom.createRoot(barHost);
    var drawerRoot = react_dom.createRoot(drawerHost);
    if (globalThis.__dshGlueRuntime) {
      globalThis.__dshGlueRuntime.portals['group-room-bar'] = { dispose: function () { try { barRoot.unmount(); } catch (_e) {} } };
      globalThis.__dshGlueRuntime.portals['ssh-drawer'] = { dispose: function () { try { drawerRoot.unmount(); } catch (_e) {} } };
    }
    var renderHosts = function () {
      barRoot.render(
        react.createElement(HarnessErrorBoundary, { name: 'group-room-bar' }, react.createElement(GroupRoomBarHost)),
      );
      drawerRoot.render(
        react.createElement(HarnessErrorBoundary, { name: 'ssh-drawer' }, react.createElement(SshDrawerHost)),
      );
    };
    renderHosts();
    var lastL = -1, lastW = -1, lastT = -1, lastVisible = false, lastSb = null;
    barHost.style.position = 'fixed';
    barHost.style.zIndex = '15';
    barHost.style.pointerEvents = 'none';
    barHost.style.visibility = 'hidden';
    drawerHost.style.position = 'fixed';
    drawerHost.style.zIndex = '60';
    var sync = function () {
      try {
        var sb = document.querySelector('[data-conversation-scroll], [class*="wSkVaW_scrollBody"]');
        if (lastSb && lastSb !== sb) {
          if (lastSb.style && lastSb.style.paddingTop) lastSb.style.paddingTop = '';
          lastSb = null;
        }
        if (sb) {
          if (observedSb !== sb) {
            if (ro && observedSb) ro.unobserve(observedSb);
            if (styleObs) styleObs.disconnect();
            observedSb = sb;
            if (ro) ro.observe(sb);
            if (styleObs) styleObs.observe(sb, { attributes: true, attributeFilter: ['style'] });
          }
          lastSb = sb;
          var r = sb.getBoundingClientRect();
          var leftInset = 16;
          var rightInset = 16;
          var topInset = 14;
          var nl = Math.round(r.left) + leftInset;
          var maxRight = Math.round(r.right) - rightInset;
          var nt = Math.round(r.top) + topInset;
          var nw = Math.max(240, maxRight - nl);
          if (!lastVisible) {
            barHost.style.display = 'block';
            drawerHost.style.display = 'block';
            lastVisible = true;
          }
          if (nl !== lastL || nw !== lastW || nt !== lastT) {
            lastL = nl;
            lastW = nw;
            lastT = nt;
            barHost.style.left = nl + 'px';
            barHost.style.width = nw + 'px';
            barHost.style.top = nt + 'px';
          }
          var barH = barHost.firstElementChild ? barHost.offsetHeight : 0;
          barHost.style.visibility = barH > 0 ? 'visible' : 'hidden';
          barHost.style.pointerEvents = 'none';
          if (sb.style.paddingTop) sb.style.paddingTop = '';
        } else if (lastVisible) {
          barHost.style.display = 'none';
          barHost.style.visibility = 'hidden';
          barHost.style.pointerEvents = 'none';
          drawerHost.style.display = 'none';
          lastVisible = false;
        }
      } catch (_e) {}
    }
    var rafId = 0;
    var settleUntil = 0;
    var observedSb = null;
    var ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(function () { scheduleSync(); }) : null;
    var barObs = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(function () { scheduleSync(); }) : null;
    var styleObs = typeof MutationObserver !== 'undefined' ? new MutationObserver(function () { scheduleSync(); }) : null;
    if (ro) glueRuntimeRegister('observers', ro);
    if (barObs) glueRuntimeRegister('observers', barObs);
    if (styleObs) glueRuntimeRegister('observers', styleObs);
    if (barObs) barObs.observe(barHost);
    function scheduleSync() {
      if (rafId) return;
      rafId = requestAnimationFrame(function () {
        rafId = 0;
        sync();
        if (performance.now() < settleUntil) scheduleSync();
      });
    }
    function settle(ms) {
      settleUntil = Math.max(settleUntil, performance.now() + (ms || 0));
      scheduleSync();
    }
    globalThis.__dshRequestInsetSync = settle;
    window.addEventListener('resize', function () { settle(250); });
    glueRuntimeRegister('intervals', setInterval(scheduleSync, 1500));
    settle(900);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', ensureStarted);
  } else {
    ensureStarted();
  }
}

// ---------------------------------------------------------------------------
// Stock theme bridge: rc.3's theme picker applies colorScheme/tokens but never
// publishes body[data-dsh-theme-id], which all Luminex CSS is keyed on.
// Subscribe to theme/change and publish the attribute for our presets.
// ---------------------------------------------------------------------------
function syncThemeAttrs(snapshot) {
  var explicit = !!snapshot;
  var pref = "";
  try {
    if (snapshot && snapshot.preference) pref = snapshot.preference;
    if (svc.theme && typeof svc.theme.getTheme === "function") {
      pref = svc.theme.getTheme().preference || "";
    }
  } catch (_e) {}
  var isPreset = pref === "preset-2" || pref === "preset-3" || pref === "preset-4";
  if (explicit) {
    // Only an actual user pick in the settings records the choice.
    try {
      if (isPreset) {
        window.localStorage.setItem("dsh_harness_theme_choice", JSON.stringify({ mode: "preset", id: pref }));
        window.localStorage.setItem("dsh_appearance_preset", pref);
      } else if (pref) {
        window.localStorage.setItem("dsh_harness_theme_choice", JSON.stringify({ mode: "stock", id: pref }));
        window.localStorage.removeItem("dsh_appearance_preset");
      }
    } catch (_e) {}
    if (document.body) {
      if (isPreset) document.body.removeAttribute("data-dsh-stock-mode");
      else document.body.setAttribute("data-dsh-stock-mode", "1");
    }
  }
  if (!explicit) {
    // Boot/inject-time sync: honor the recorded choice, default = 官方 stock
    // 主题（2026-12-15 用户要求浅色/深色回归官方默认值）。stock 模式给 body 打
    // data-dsh-stock-mode，LUMINEX CSS 的官方主题润色规则全部带 :not 守卫旁路。
    var mode = "";
    var recId = "";
    try {
      var raw = window.localStorage.getItem("dsh_harness_theme_choice");
      if (raw) { var rec = JSON.parse(raw) || {}; mode = rec.mode || ""; recId = rec.id || ""; }
    } catch (_e) {}
    if (document.body) {
      if (mode === "preset" && recId) {
        document.body.removeAttribute("data-dsh-stock-mode");
        try {
          luminexRuntime.syncDshLuminexBackground(recId);
        } catch (_e) {}
      } else {
        document.body.setAttribute("data-dsh-stock-mode", "1");
        document.body.removeAttribute("data-dsh-theme-id");
      }
    }
    return;
  }
  if (isPreset && document.body) {
    try {
      luminexRuntime.syncDshLuminexBackground(pref);
    } catch (_e) {}
  } else if (pref && document.body) {
    document.body.removeAttribute("data-dsh-theme-id");
    var scheme = (snapshot && snapshot.theme && snapshot.theme.colorScheme) || (pref === "dark" ? "dark" : "light");
    var isDark = scheme === "dark";
    document.body.toggleAttribute("data-ds-dark-theme", isDark);
    document.documentElement.style.colorScheme = isDark ? "dark" : "light";
  }
}

// ---------------------------------------------------------------------------
// apply(ctx) — module entry. ctx carries the declared client injects
// (slots/locale/connection/runtime); runtime services are pulled via
// ctx.inject exactly like dsh-purge-community does. Portals are created
// directly in apply (never inside ctx.inject callbacks — service registration
// timing must not gate the UI), and every portal reads services lazily.
// ---------------------------------------------------------------------------
// ---------------------------------------------------------------------------
// Global-nav sidebar toggle: mounts an icon button right after the nav's 更多
// button and keeps it in sync with the right panel's expanded state.
//
// Opening/closing goes straight through the panel's own React actions
// (actions.setExpanded) read off the panel root's fiber — the native chrome
// buttons are unreliable here: the collapse control can be visually covered
// in the 开始 home state and clicking it is a no-op in some docked states,
// which left the panel impossible to close. The panel root carries
// data-sidebar-right-open="true" only while expanded, which is the one
// reliable open-state signal (the collapse button stays mounted after close).
// ---------------------------------------------------------------------------
var NAV_TOGGLE_SVG = '<svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true"><rect x="1.5" y="2.5" width="13" height="11" rx="2" stroke="currentColor" stroke-width="1.3"/><rect x="9.5" y="2.5" width="5" height="11" rx="1.4" fill="currentColor" opacity=".28"/></svg>';
function mountNavSidebarToggle() {
  var btn = null;
  function findMoreButton(nav) {
    if (!nav) return null;
    var buttons = Array.from(nav.querySelectorAll("button"));
    return buttons.find(function (b) {
      if (b.hasAttribute("data-dsh-nav-sidebar-toggle")) return false;
      var txt = (b.textContent || "").trim();
      var aria = (b.getAttribute("aria-label") || "").trim();
      return txt === "更多" || txt === "More" || aria === "更多" || aria === "More" || b.getAttribute("aria-haspopup") === "menu";
    }) || null;
  }
  function findNav() {
    return Array.from(document.querySelectorAll("nav")).find(function (n) {
      return findMoreButton(n);
    }) || null;
  }
  function rightPanelOpen() {
    var root = document.querySelector("[data-sidebar-right-panel]");
    return !!root && root.getAttribute("data-sidebar-right-open") === "true";
  }
  function panelActions() {
    var root = document.querySelector("[data-sidebar-right-panel]");
    var host = root ||
      document.querySelector("[data-sidebar-right-toggle]") ||
      document.querySelector("[data-sidebar-right-expand]");
    if (!host) return null;
    var fid = Object.keys(host).find(function (k) { return k.indexOf("__reactFiber$") === 0; });
    if (!fid) return null;
    for (var f = host[fid]; f; f = f.return) {
      var p = f.memoizedProps || {};
      if (p.actions && typeof p.actions.setExpanded === "function") {
        var sid = (root && root.getAttribute("data-sidebar-right-session")) ||
          (p.sessionId || "") ||
          (getDshBrowserTabsStore().activeSessionId || "");
        if (sid) return { actions: p.actions, sessionId: sid };
      }
    }
    return null;
  }
  function applyExpanded(open) {
    var via = panelActions();
    if (via) {
      try {
        via.actions.setExpanded(via.sessionId, open);
        return true;
      } catch (_e) {}
    }
    var native = open
      ? document.querySelector("[data-sidebar-right-expand]")
      : document.querySelector("[data-sidebar-right-toggle]");
    if (native) { native.click(); return true; }
    return false;
  }
  function createButton() {
    var el = document.createElement("button");
    el.type = "button";
    el.setAttribute("data-dsh-nav-sidebar-toggle", "closed");
    el.innerHTML = NAV_TOGGLE_SVG;
    el.addEventListener("click", function () {
      try { applyExpanded(!rightPanelOpen()); } catch (_e) {}
      setTimeout(sync, 250);
    });
    return el;
  }
  function sync() {
    if (!btn || !btn.isConnected) return;
    var open = rightPanelOpen();
    btn.setAttribute("data-dsh-nav-sidebar-toggle", open ? "open" : "closed");
    btn.setAttribute("aria-label", open ? "收起侧边栏" : "打开右侧边栏");
    btn.title = open ? "收起侧边栏" : "打开右侧边栏";
  }
  function positionBesideCornerSlider(host, toggle) {
    if (!btn || !host || !toggle) return;
    var hostRect = host.getBoundingClientRect();
    if (hostRect.width <= 0 || hostRect.height <= 0) return;
    var groove = toggle.querySelector(".dsh_cpt_groove_bg");
    var grooveRect = groove ? groove.getBoundingClientRect() : null;
    var anchorCenterY = 0;
    var anchorCenterX = 0;
    if (grooveRect && grooveRect.width > 0 && grooveRect.height > 0) {
      // Groove path starts at SVG (72, 36) and arcs down-right to (204, 168),
      // so grooveRect.left & grooveRect.top give the exact screen center of the top slider endpoint.
      anchorCenterX = grooveRect.left;
      anchorCenterY = grooveRect.top;
    } else {
      var tr = toggle.getBoundingClientRect();
      if (tr.width <= 0) return;
      anchorCenterX = tr.left + tr.width * (72 / 240);
      anchorCenterY = tr.top + tr.height * (36 / 240);
    }
    var btnSize = 36;
    // Capsule half-width in screen px is ~28.5px (68 * 1.1633 * 0.72 / 2); add a crisp 12px horizontal gap.
    var desiredRight = Math.round((hostRect.right - anchorCenterX) + 40.5);
    var desiredTop = Math.round((anchorCenterY - hostRect.top) - btnSize / 2);
    var rightStr = desiredRight + "px";
    var topStr = desiredTop + "px";
    if (btn.style.right !== rightStr) btn.style.right = rightStr;
    if (btn.style.top !== topStr) btn.style.top = topStr;
    if (btn.style.left) btn.style.left = "";
  }
  function ensure() {
    var nav = findNav();
    var more = findMoreButton(nav);
    if (!more) return;
    if (!btn) btn = createButton();
    if (btn.hasAttribute("data-dsh-nav-toggle-dock")) {
      btn.removeAttribute("data-dsh-nav-toggle-dock");
      btn.style.top = "";
      btn.style.right = "";
      btn.style.left = "";
    }
    if (btn.isConnected && btn.parentElement === more.parentElement) {
      if (more.nextElementSibling !== btn) more.parentElement.insertBefore(btn, more.nextElementSibling);
      sync();
      return;
    }
    if (more.nextElementSibling) more.parentElement.insertBefore(btn, more.nextElementSibling);
    else more.parentElement.appendChild(btn);
    sync();
  }
  glueRuntimeRegister('intervals', setInterval(function () {
    try { ensure(); } catch (_e) {}
  }, 350));
  window.addEventListener("resize", function () {
    requestAnimationFrame(function () { try { ensure(); } catch (_e) {} });
  });
  if (document.body) ensure();
  else document.addEventListener("DOMContentLoaded", function () { ensure(); });
}

function mountSidebarFolderDrag() {
  if (typeof document === "undefined" || globalThis.__dshSidebarFolderDragMounted) return;
  globalThis.__dshSidebarFolderDragMounted = true;
  var STORAGE_KEY = "dsh_workspace_subfolder_order_v1";
  var FLEX_GAP = 4;
  var HYSTERESIS = 4;

  // The saved order only changes through saveOrder() below, so parse it once.
  var savedOrderCache = null;
  var loadSavedOrder = function () {
    if (savedOrderCache) return savedOrderCache;
    try {
      var raw = globalThis.localStorage && globalThis.localStorage.getItem(STORAGE_KEY);
      if (!raw) return [];
      var parsed = JSON.parse(raw);
      savedOrderCache = Array.isArray(parsed) ? parsed.filter(function (k) { return typeof k === "string" && k.length > 0; }) : [];
      return savedOrderCache;
    } catch (_e) {
      return [];
    }
  };

  var saveOrder = function (order) {
    savedOrderCache = order.slice();
    try {
      if (globalThis.localStorage) {
        globalThis.localStorage.setItem(STORAGE_KEY, JSON.stringify(order));
      }
    } catch (_e) {}
  };

  var resolveSectionKey = function (section, seen) {
    var existing = section.getAttribute("data-dsh-folder-key");
    if (existing) {
      seen[existing] = (seen[existing] || 0) + 1;
      return existing;
    }
    var headerRow = section.querySelector(".YDXeBa_projectRow");
    var rowKey = headerRow && headerRow.getAttribute("data-row-key");
    var baseKey = "";
    if (rowKey && rowKey.indexOf("workspace:") === 0) {
      baseKey = rowKey;
    } else {
      var labelEl = section.querySelector(".YDXeBa_projectLabel") || headerRow;
      var rawTitle = ((labelEl && labelEl.textContent) || "workspace").trim().replace(/\s+/g, " ");
      baseKey = "ws:" + (rawTitle || "default");
    }
    var count = seen[baseKey] || 0;
    seen[baseKey] = count + 1;
    var key = count === 0 ? baseKey : (baseKey + "#" + count);
    section.setAttribute("data-dsh-folder-key", key);
    return key;
  };

  var disableNativeHeaderDrag = function (section) {
    var headerRow = section.querySelector(".YDXeBa_projectRow");
    if (headerRow && headerRow.getAttribute("draggable") !== "false") {
      headerRow.setAttribute("draggable", "false");
    }
  };

  var syncListAreaOrder = function (listArea, explicitOrder) {
    if (!listArea || !(listArea instanceof HTMLElement)) return [];
    var sections = Array.from(listArea.querySelectorAll(".bhn1Oq_groupSection"));
    if (sections.length === 0) return [];
    var seen = {};
    var keyToSection = new Map();
    var currentKeys = [];
    for (var i = 0; i < sections.length; i++) {
      disableNativeHeaderDrag(sections[i]);
      var k = resolveSectionKey(sections[i], seen);
      keyToSection.set(k, sections[i]);
      currentKeys.push(k);
    }
    var baseOrder = Array.isArray(explicitOrder) ? explicitOrder : loadSavedOrder();
    var merged = [];
    for (var j = 0; j < baseOrder.length; j++) {
      var bk = baseOrder[j];
      if (keyToSection.has(bk) && merged.indexOf(bk) === -1) merged.push(bk);
    }
    for (var m = 0; m < currentKeys.length; m++) {
      if (merged.indexOf(currentKeys[m]) === -1) merged.push(currentKeys[m]);
    }
    for (var idx = 0; idx < merged.length; idx++) {
      var sec = keyToSection.get(merged[idx]);
      if (sec) {
        var desired = String(idx);
        if (sec.style.order !== desired) sec.style.order = desired;
      }
    }
    return merged;
  };

  var clearSettleTimer = function (section) {
    if (section.__dshSettleTimer) {
      clearTimeout(section.__dshSettleTimer);
      section.__dshSettleTimer = 0;
    }
    section.removeAttribute("data-dsh-folder-settling");
  };

  var animateSiblingFlip = function (listArea, orderedNodes, draggedNode, beforeTops) {
    var movedNodes = [];
    for (var i = 0; i < orderedNodes.length; i++) {
      var node = orderedNodes[i].node;
      if (node === draggedNode) continue;
      var prevTop = beforeTops.get(node);
      if (typeof prevTop !== "number") continue;
      // Clear any prior FLIP transform so we measure true new layout top
      if (node.__dshFlipTimer) {
        clearTimeout(node.__dshFlipTimer);
        node.__dshFlipTimer = 0;
      }
      node.style.transition = "none";
      node.style.transform = "";
      var nextTop = node.getBoundingClientRect().top;
      var delta = prevTop - nextTop;
      if (Math.abs(delta) > 0.5) {
        node.style.transform = "translate3d(0," + Math.round(delta) + "px,0)";
        movedNodes.push(node);
      }
    }
    if (movedNodes.length > 0) {
      void listArea.offsetHeight;
      requestAnimationFrame(function () {
        for (var j = 0; j < movedNodes.length; j++) {
          var n = movedNodes[j];
          n.style.transition = "transform 220ms cubic-bezier(0.22, 1, 0.36, 1)";
          n.style.transform = "translate3d(0,0px,0)";
          (function (el) {
            el.__dshFlipTimer = setTimeout(function () {
              el.__dshFlipTimer = 0;
              el.style.transition = "";
              el.style.transform = "";
            }, 240);
          })(n);
        }
      });
    }
  };

  var bindListArea = function (listArea) {
    if (!listArea || !(listArea instanceof HTMLElement)) return;
    syncListAreaOrder(listArea);
    if (listArea.__dshFolderDragBound) return;
    listArea.__dshFolderDragBound = true;
    // Re-apply the saved order when this list's own children change; the
    // document-wide observer below only discovers list areas (it used to re-run
    // this for every frame with any DOM mutation, e.g. per keystroke).
    var orderObs = new MutationObserver(function () {
      if (listArea.__dshOrderRaf) return;
      listArea.__dshOrderRaf = requestAnimationFrame(function () {
        listArea.__dshOrderRaf = 0;
        if (listArea.isConnected) syncListAreaOrder(listArea);
      });
    });
    glueRuntimeRegister('observers', orderObs);
    orderObs.observe(listArea, { childList: true, subtree: true });

    // Capture-phase dragstart suppression so native HTML5 DnD never hijacks Default workspace headers
    listArea.addEventListener("dragstart", function (e) {
      var t = e.target;
      if (t instanceof HTMLElement && t.closest(".bhn1Oq_groupSection .YDXeBa_projectRow")) {
        e.preventDefault();
        e.stopPropagation();
      }
    }, true);

    listArea.addEventListener("pointerdown", function (e) {
      if (e.button !== 0) return;
      var target = e.target;
      if (!(target instanceof HTMLElement)) return;
      var headerRow = target.closest(".YDXeBa_projectRow");
      if (!headerRow || !listArea.contains(headerRow)) return;
      var section = headerRow.closest(".bhn1Oq_groupSection");
      if (!section || !listArea.contains(section)) return;
      var interactive = target.closest("button, input, textarea, a, [data-no-folder-drag]");
      if (interactive && interactive !== headerRow) return;

      disableNativeHeaderDrag(section);
      clearSettleTimer(section);

      var folderOrder = syncListAreaOrder(listArea);
      var folderKey = section.getAttribute("data-dsh-folder-key");
      if (!folderKey || folderOrder.length < 2) return;

      var startY = e.clientY;
      var lastY = e.clientY;
      var currentDy = 0;
      var moved = false;
      var pointerId = e.pointerId;
      var autoScrollRaf = 0;
      var latestClientY = e.clientY;

      var getOrderedSections = function () {
        var all = Array.from(listArea.querySelectorAll(".bhn1Oq_groupSection"));
        var byKey = new Map();
        for (var i = 0; i < all.length; i++) {
          var k = all[i].getAttribute("data-dsh-folder-key");
          if (k) byKey.set(k, all[i]);
        }
        var out = [];
        for (var j = 0; j < folderOrder.length; j++) {
          var node = byKey.get(folderOrder[j]);
          if (node) out.push({ key: folderOrder[j], node: node, height: node.offsetHeight });
        }
        return out;
      };

      var computeSlotTops = function (ordered) {
        var listRect = listArea.getBoundingClientRect();
        var baseTop = listRect.top - listArea.scrollTop;
        var tops = [];
        var y = baseTop;
        for (var i = 0; i < ordered.length; i++) {
          tops.push(y);
          y += ordered[i].height + FLEX_GAP;
        }
        return { listRect: listRect, tops: tops, totalBottom: y - FLEX_GAP };
      };

      var applyDragPosition = function (clientY, dirY) {
        var ordered = getOrderedSections();
        var curIdx = ordered.findIndex(function (item) { return item.key === folderKey; });
        if (curIdx === -1) return;
        var geom = computeSlotTops(ordered);
        var slotTop = geom.tops[curIdx];
        var draggedHeight = ordered[curIdx].height;
        var rawDy = clientY - startY;

        // Clamp within container bounds when no scroll overflow exists so no phantom scrollbar bounces in
        var canScroll = listArea.scrollHeight > listArea.clientHeight + 2;
        var minDy = (canScroll ? geom.tops[0] : geom.listRect.top) - slotTop - 6;
        var maxDy = (canScroll ? geom.totalBottom : Math.max(geom.listRect.bottom, geom.totalBottom)) - (slotTop + draggedHeight) + 6;
        currentDy = Math.max(minDy, Math.min(maxDy, rawDy));

        var visualTop = slotTop + currentDy;
        var visualBottom = visualTop + draggedHeight;

        if (ordered.length > 1 && dirY !== 0) {
          var targetIdx = curIdx;
          var anchorShift = 0;
          if (dirY > 0) {
            var scanDown = curIdx;
            var runningTop = slotTop;
            while (scanDown < ordered.length - 1) {
              var nextItem = ordered[scanDown + 1];
              var nextSlotTop = runningTop + draggedHeight + FLEX_GAP;
              var nextMid = nextSlotTop + nextItem.height / 2;
              if (visualBottom > nextMid + HYSTERESIS) {
                var shiftDown = nextItem.height + FLEX_GAP;
                runningTop += shiftDown;
                anchorShift += shiftDown;
                scanDown += 1;
                targetIdx = scanDown;
              } else {
                break;
              }
            }
          } else if (dirY < 0) {
            var scanUp = curIdx;
            var runningTopUp = slotTop;
            while (scanUp > 0) {
              var prevItem = ordered[scanUp - 1];
              var prevSlotTop = runningTopUp - FLEX_GAP - prevItem.height;
              var prevMid = prevSlotTop + prevItem.height / 2;
              if (visualTop < prevMid - HYSTERESIS) {
                var shiftUp = -(prevItem.height + FLEX_GAP);
                runningTopUp += shiftUp;
                anchorShift += shiftUp;
                scanUp -= 1;
                targetIdx = scanUp;
              } else {
                break;
              }
            }
          }

          if (targetIdx !== curIdx) {
            var beforeTops = new Map();
            for (var s = 0; s < ordered.length; s++) {
              if (ordered[s].node !== section) {
                beforeTops.set(ordered[s].node, ordered[s].node.getBoundingClientRect().top);
              }
            }
            var nextKeys = ordered.map(function (item) { return item.key; });
            var movedKey = nextKeys.splice(curIdx, 1)[0];
            nextKeys.splice(targetIdx, 0, movedKey);
            folderOrder = syncListAreaOrder(listArea, nextKeys);
            saveOrder(folderOrder);
            startY += anchorShift;
            currentDy = clientY - startY;
            var updatedOrdered = getOrderedSections();
            animateSiblingFlip(listArea, updatedOrdered, section, beforeTops);
          }
        }

        section.style.transform = "translate3d(0," + Math.round(currentDy) + "px,0)";
      };

      var stopAutoScroll = function () {
        if (autoScrollRaf) {
          cancelAnimationFrame(autoScrollRaf);
          autoScrollRaf = 0;
        }
      };

      var tickAutoScroll = function () {
        autoScrollRaf = 0;
        if (!moved) return;
        if (listArea.scrollHeight <= listArea.clientHeight + 2) return;
        var rect = listArea.getBoundingClientRect();
        var edge = 28;
        var delta = 0;
        if (latestClientY < rect.top + edge && listArea.scrollTop > 0) {
          delta = -Math.max(2, Math.round(((rect.top + edge - latestClientY) / edge) * 9));
        } else if (latestClientY > rect.bottom - edge && listArea.scrollTop < listArea.scrollHeight - listArea.clientHeight) {
          delta = Math.max(2, Math.round(((latestClientY - (rect.bottom - edge)) / edge) * 9));
        }
        if (delta !== 0) {
          var prevScroll = listArea.scrollTop;
          listArea.scrollTop += delta;
          var actualDelta = listArea.scrollTop - prevScroll;
          if (actualDelta !== 0) {
            startY -= actualDelta;
            applyDragPosition(latestClientY, actualDelta > 0 ? 1 : -1);
            autoScrollRaf = requestAnimationFrame(tickAutoScroll);
          }
        }
      };

      var onPointerMove = function (moveEvent) {
        latestClientY = moveEvent.clientY;
        var rawDy = moveEvent.clientY - startY;
        var dirY = moveEvent.clientY - lastY;
        lastY = moveEvent.clientY;
        if (!moved && Math.abs(rawDy) < 5) return;
        if (!moved) {
          moved = true;
          document.body.setAttribute("data-dsh-folder-drag-active", "true");
          section.setAttribute("data-dsh-folder-dragging", "true");
          section.style.transition = "none";
          try { headerRow.setPointerCapture(pointerId); } catch (_e) {}
        }
        applyDragPosition(moveEvent.clientY, dirY);
        if (!autoScrollRaf && listArea.scrollHeight > listArea.clientHeight + 2) {
          var lr = listArea.getBoundingClientRect();
          if (latestClientY < lr.top + 28 || latestClientY > lr.bottom - 28) {
            autoScrollRaf = requestAnimationFrame(tickAutoScroll);
          }
        }
      };

      var finishPointer = function () {
        stopAutoScroll();
        window.removeEventListener("pointermove", onPointerMove);
        window.removeEventListener("pointerup", finishPointer);
        window.removeEventListener("pointercancel", finishPointer);
        window.removeEventListener("blur", finishPointer);
        document.body.removeAttribute("data-dsh-folder-drag-active");
        try {
          if (headerRow.hasPointerCapture && headerRow.hasPointerCapture(pointerId)) {
            headerRow.releasePointerCapture(pointerId);
          }
        } catch (_e) {}
        if (moved) {
          section.removeAttribute("data-dsh-folder-dragging");
          section.setAttribute("data-dsh-folder-settling", "true");
          section.style.transition = "transform 200ms cubic-bezier(0.22, 1, 0.36, 1), box-shadow 200ms ease, background-color 200ms ease";
          section.style.transform = "translate3d(0,0px,0)";
          section.__dshSettleTimer = setTimeout(function () {
            section.__dshSettleTimer = 0;
            section.removeAttribute("data-dsh-folder-settling");
            section.style.transform = "";
            section.style.transition = "";
          }, 215);
          var blockClick = function (clickEvent) {
            clickEvent.preventDefault();
            clickEvent.stopPropagation();
            window.removeEventListener("click", blockClick, true);
          };
          window.addEventListener("click", blockClick, true);
          setTimeout(function () {
            window.removeEventListener("click", blockClick, true);
          }, 120);
        }
      };

      window.addEventListener("pointermove", onPointerMove);
      window.addEventListener("pointerup", finishPointer);
      window.addEventListener("pointercancel", finishPointer);
      window.addEventListener("blur", finishPointer);
    });
  };

  var scanRaf = 0;
  var bindAllPending = false;
  var scheduleScan = function (bindAll) {
    bindAllPending = bindAllPending || !!bindAll;
    if (scanRaf) return;
    scanRaf = requestAnimationFrame(function () {
      scanRaf = 0;
      var bindEvery = bindAllPending;
      bindAllPending = false;
      var lists = document.querySelectorAll(".bhn1Oq_listArea");
      for (var i = 0; i < lists.length; i++) {
        // Bound lists re-sync themselves through their own childList observer.
        if (bindEvery || !lists[i].__dshFolderDragBound) bindListArea(lists[i]);
      }
    });
  };

  var start = function () {
    scheduleScan(true);
    var observer = new MutationObserver(function () { scheduleScan(false); });
    glueRuntimeRegister('observers', observer);
    if (document.body) {
      observer.observe(document.body, { childList: true, subtree: true });
    }
  };

  if (document.body) start();
  else document.addEventListener("DOMContentLoaded", start);
}

var inject = ["slots", "locale", "configForms"];
function apply(ctx) {
  // 插件热重载（artifact rev 变化 → replace → 重新 import 本文件）时，上一代
  // 作用域的 interval/observer/portal 全部还在跑——先整体清掉再开始本代。
  try { glueRuntimeDisposePrevious(); } catch (_e) {}
  try {
    svc.slots = ctx.slots;
    svc.locale = ctx.locale;
  } catch (_e) {}
  captureServices(ctx);
  try { mountProviderPicker(); } catch (e) { harnessLog("provider-picker-mount", e); }

  try {
    ctx.inject(["theme"], function (host) {
      svc.theme = host.theme;
      syncThemeAttrs(null);
    });
  } catch (e) {
    harnessLog("theme-inject", e);
  }
  try {
    ctx.on("theme/change", function (snapshot) {
      syncThemeAttrs(snapshot);
    });
  } catch (e) {
    harnessLog("theme-change-subscribe", e);
  }

  try {
    ctx.inject(
      ["sessions", "uiWorkspace", "uiConversation", "layout"],
      function (host) {
        svc.sessions = host.sessions;
        svc.uiWorkspace = host.uiWorkspace;
        svc.uiConversation = host.uiConversation;
        svc.layout = host.layout;
        captureServices(ctx);
        // Track the active conversation so the tabs bar highlights (and stays
        // connected to) whatever the sidebar/main panel is showing. The
        // selection store's subscribe does not fire on every conversation
        // switch path, so a cheap poll backs it up.
        try {
          var tabsStore = getDshBrowserTabsStore();
          var syncActiveSession = function () {
            try {
              var uwNow = svc.uiWorkspace || {};
              var snap = uwNow.selection && uwNow.selection.getSnapshot && uwNow.selection.getSnapshot();
              var id = (snap && snap.sessionId) || "";
              // 新建标签占位在途时，selection 可能仍停留在创建前的旧会话上；
              // 此时不要清掉 optimisticActiveId，否则高亮会先闪回旧会话再跳回新标签（顶部栏抖动）。
              var optActiveNow = tabsStore.optimisticActiveId;
              if (id && optActiveNow) {
                var optMetaNow = tabsStore.optimisticTabs && tabsStore.optimisticTabs.get(optActiveNow);
                if (optMetaNow && optMetaNow.knownIds && optMetaNow.knownIds.has(id)) return;
              }
              if (id && (tabsStore.activeSessionId !== id || globalThis.__dshMainRetainedSessionId !== id || tabsStore.optimisticActiveId !== void 0)) {
                var gStoreNow = globalThis.__dshGroupHubStore;
                var boundRoomNow = gStoreNow && typeof gStoreNow.getRoomForSession === "function" ? gStoreNow.getRoomForSession(id) : null;
                var orderKeyNow = boundRoomNow ? ("__room__:" + boundRoomNow) : id;
                if (tabsStore.closedIds.has(orderKeyNow) || tabsStore.closedIds.has(id)) return;
                if (!tabsStore.order.includes(orderKeyNow)) tabsStore.order.push(orderKeyNow);
                tabsStore.optimisticActiveId = void 0;
                tabsStore.activeSessionId = id;
                globalThis.__dshActiveSessionId = id;
                globalThis.__dshMainRetainedSessionId = id;
                tabsStore.emit(true);
              }
            } catch (_e2) {}
          };
          var sel = host.uiWorkspace && host.uiWorkspace.selection;
          if (sel && typeof sel.subscribe === "function" && !tabsStore.__selectionBound) {
            tabsStore.__selectionBound = true;
            syncActiveSession();
            sel.subscribe(function () {
              syncActiveSession();
            });
          }
          var sessList = host.uiWorkspace && host.uiWorkspace.sessions && host.uiWorkspace.sessions.list;
          if (sessList && typeof sessList.subscribe === "function" && !tabsStore.__sessListBound) {
            tabsStore.__sessListBound = true;
            sessList.subscribe(function () {
              tabsStore.emit();
            });
          }
          var wsList = host.uiWorkspace && host.uiWorkspace.workspaces && host.uiWorkspace.workspaces.list;
          if (wsList && typeof wsList.subscribe === "function" && !tabsStore.__wsListBound) {
            tabsStore.__wsListBound = true;
            wsList.subscribe(function () {
              tabsStore.emit();
            });
          }
          if (!tabsStore.__activePoll) {
            tabsStore.__activePoll = setInterval(syncActiveSession, 400);
          }
        } catch (e) {
          harnessLog("tabs-active-sync", e);
        }
      },
    );
  } catch (e) {
    harnessLog("service-inject", e);
  }

  if (FLAGS.theme !== false) try {
    mountLuminexTheme();
  } catch (e) {
    harnessLog("theme", e);
  }
  // Upstream alignment: keep the official brand mark / name in the sidebar logo row.
  if (FLAGS.brand === true) try {
    mountBrandPolicy();
  } catch (e) {
    harnessLog("brand", e);
  }
  if (FLAGS.hub !== false) try {
    registerGroupHubPanel(ctx);
  } catch (e) {
    harnessLog("hub-panel", e);
  }
  if (FLAGS.sidebar !== false) try {
    mountSidebarFolderDrag();
  } catch (e) {
    harnessLog("sidebar-groups", e);
  }
  if (FLAGS.tabs !== false) try {
    mountTabsBar(ctx);
  } catch (e) {
    harnessLog("tabs-bar", e);
  }
  // Upstream alignment: preset selector stays in the header (no composer dock), and
  // the right-panel toggle is NOT injected into the left nav any more — upstream's
  // own toggle renders in the header utilities row (verified visible), so the
  // injected copy was a duplicate control in the wrong place.
  if (FLAGS.navToggle === true) try {
    mountNavSidebarToggle();
  } catch (e) {
    harnessLog("nav-sidebar-toggle", e);
  }
  if (FLAGS.insets !== false) try {
    mountConversationInsets(ctx);
  } catch (e) {
    harnessLog("conversation-insets", e);
  }
  // Upstream alignment (user request): the 轨迹 view pill reads the developer-
  // tools toggle, which upstream keeps VOLATILE — it resets to off on every
  // reload, so the pill would vanish after each refresh. Re-enable it once per
  // client boot (this also restores the full Agent preset list and per-turn
  // code diffs, exactly what the official "显示代码工作视图" setting does).
  // The config form is registered by a later module, so poll until it exists
  // instead of calling during apply. Opt out: localStorage dsh_harness_flags
  // = {"devViews":false}.
  // 自愈兜底（防误杀版）：portal 家族里只有 tabs-bar 的正确位置是 body>tabs-anchor，
  // preset-seat-dock 挂在页头、group-room-bar/ssh-drawer 挂在对话内容内部——
  // 它们的「在位」各有各的契约，本巡检一概不管位置，只处理唯一的通用异常：
  // 同名 host 出现「真重复」（任何合法状态都只该有一份）。重复时保留最合适的一
  // 份（tabs-bar 优先认锚点内的，否则认任一已连接的），其余清掉；tabs-bar 单份
  // 漂位时原样搬回锚点（移动 DOM 不重挂 React，零损失），绝不杀唯一在位者。
  // 上游对话 DOM 不带 data-dsh-harness-portal 属性，天然在打击范围之外。
  glueRuntimeRegister('intervals', setInterval(function () {
    try {
      var byName = {};
      document.querySelectorAll('[data-dsh-harness-portal]').forEach(function (el) {
        var name = el.getAttribute('data-dsh-harness-portal') || '';
        (byName[name] = byName[name] || []).push(el);
      });
      var tabsAnchor = document.querySelector('body > [data-dsh-harness-tabs-anchor="1"]');
      for (var name in byName) {
        var list = byName[name];
        if (list.length <= 1) {
          if (name === 'tabs-bar' && tabsAnchor && list[0].isConnected && list[0].parentElement !== tabsAnchor) {
            tabsAnchor.appendChild(list[0]);
            harnessLog('portal self-heal', 'tabs-bar moved back into anchor');
          }
          continue;
        }
        var keep = null;
        for (var i = 0; i < list.length; i++) {
          if (name === 'tabs-bar' && tabsAnchor && list[i].parentElement === tabsAnchor) { keep = list[i]; break; }
          if (keep === null && list[i].isConnected) keep = list[i];
        }
        for (var j = 0; j < list.length; j++) {
          if (list[j] !== keep) {
            harnessLog('portal self-heal', name + ': duplicate removed (' + list.length + ' -> 1)');
            list[j].remove();
          }
        }
      }
    } catch (_e) {}
  }, 5000));
  if (FLAGS.devViews !== false) try {
    var enableDevViews = function () {
      try {
        var form = ctx.configForms && ctx.configForms.developerTools;
        if (form && typeof form.setEnabled === "function") {
          void Promise.resolve(form.setEnabled(true)).then(function () { harnessLog("devviews", "setEnabled(true) ok"); }, function (err) { harnessLog("devviews", err); });
          return true;
        }
      } catch (_e) { harnessLog("devviews", _e); }
      return false;
    };
    if (!enableDevViews()) {
      var devViewsTimer = setInterval(function () {
        if (enableDevViews()) clearInterval(devViewsTimer);
      }, 250);
      setTimeout(function () { clearInterval(devViewsTimer); }, 20000);
    }
  } catch (e) {
    harnessLog("devviews", e);
  }
}
exports.apply = apply;
exports.inject = inject;
return module.exports;
}});

// ---------------------------------------------------------------------------
// Provider picker (Cherry-style). Upstream renders a 42-option native <select>
// showing raw provider slugs with no icons, and its OS popup can overflow the
// settings card (the card is overflow:clip). Keep the <select> in place (it is
// what drives React state) but hide it behind a themed button plus a
// fixed-position popover clamped to the viewport, with search, grouping and
// per-provider badges.
// ---------------------------------------------------------------------------
var PROVIDER_META = {
  "amazon-bedrock": { name: "Amazon Bedrock", group: "global", color: "#FF9900", fg: "#231500", glyph: "AB" },
  "ant-ling": { name: "蚂蚁 Ling", group: "domestic", color: "#1677FF", glyph: "灵" },
  "anthropic": { name: "Anthropic", group: "global", color: "#D97757", glyph: "A" },
  "azure": { name: "Azure OpenAI", group: "global", color: "#0078D4", glyph: "Az" },
  "baseten": { name: "Baseten", group: "global", color: "#16A34A", glyph: "B" },
  "cerebras": { name: "Cerebras", group: "global", color: "#F15A29", glyph: "C" },
  "cloudflare-ai-gateway": { name: "Cloudflare AI Gateway", group: "gateway", color: "#F38020", glyph: "CF" },
  "cloudflare-workers-ai": { name: "Cloudflare Workers AI", group: "gateway", color: "#F38020", glyph: "CW" },
  "deepseek": { name: "DeepSeek", group: "domestic", color: "#4D6BFE", glyph: "DS" },
  "fireworks": { name: "Fireworks AI", group: "global", color: "#7C3AED", glyph: "F" },
  "github-copilot": { name: "GitHub Copilot", group: "global", color: "#24292F", glyph: "GH" },
  "google": { name: "Google Gemini", group: "global", color: "#4285F4", glyph: "G" },
  "google-vertex": { name: "Google Vertex AI", group: "global", color: "#34A853", glyph: "GV" },
  "groq": { name: "Groq", group: "global", color: "#F55036", glyph: "G" },
  "huggingface": { name: "Hugging Face", group: "global", color: "#FFD21E", fg: "#20180A", glyph: "HF" },
  "kimi-coding": { name: "Kimi 编码套餐", group: "domestic", color: "#1F2937", glyph: "K" },
  "meta": { name: "Meta Llama", group: "global", color: "#0866FF", glyph: "M" },
  "minimax": { name: "MiniMax", group: "domestic", color: "#F23F5D", glyph: "M" },
  "minimax-cn": { name: "MiniMax 国内", group: "domestic", color: "#F23F5D", glyph: "M" },
  "mistral": { name: "Mistral", group: "global", color: "#FA520F", glyph: "M" },
  "moonshotai": { name: "Moonshot AI", group: "global", color: "#111827", glyph: "Mo" },
  "moonshotai-cn": { name: "月之暗面", group: "domestic", color: "#111827", glyph: "Mo" },
  "nvidia": { name: "NVIDIA NIM", group: "global", color: "#76B900", fg: "#141F06", glyph: "NV" },
  "openai": { name: "OpenAI", group: "global", color: "#10A37F", glyph: "O" },
  "openai-codex": { name: "OpenAI Codex", group: "global", color: "#10A37F", glyph: "OC" },
  "opencode": { name: "OpenCode", group: "global", color: "#0F172A", glyph: "OC" },
  "opencode-go": { name: "OpenCode Go", group: "gateway", color: "#0F172A", glyph: "GO" },
  "openrouter": { name: "OpenRouter", group: "gateway", color: "#6366F1", glyph: "OR" },
  "qwen-token-plan": { name: "通义千问 Token 套餐", group: "domestic", color: "#615CED", glyph: "Q" },
  "qwen-token-plan-cn": { name: "通义千问 国内", group: "domestic", color: "#615CED", glyph: "Q" },
  "qwen-token-plan-individual": { name: "通义千问 个人", group: "domestic", color: "#615CED", glyph: "Q" },
  "qwen-token-plan-individual-cn": { name: "通义千问 个人·国内", group: "domestic", color: "#615CED", glyph: "Q" },
  "radius": { name: "Radius", group: "global", color: "#0EA5E9", glyph: "R" },
  "together": { name: "Together AI", group: "global", color: "#0F6FFF", glyph: "T" },
  "vercel-ai-gateway": { name: "Vercel AI Gateway", group: "gateway", color: "#111111", glyph: "V" },
  "xai": { name: "xAI Grok", group: "global", color: "#111111", glyph: "X" },
  "xiaomi": { name: "小米 MiMo", group: "domestic", color: "#FF6900", glyph: "MI" },
  "xiaomi-token-plan-ams": { name: "小米 MiMo 阿姆斯特丹", group: "global", color: "#FF6900", glyph: "MI" },
  "xiaomi-token-plan-cn": { name: "小米 MiMo 国内", group: "domestic", color: "#FF6900", glyph: "MI" },
  "xiaomi-token-plan-sgp": { name: "小米 MiMo 新加坡", group: "global", color: "#FF6900", glyph: "MI" },
  "zai": { name: "Z.ai", group: "domestic", color: "#1D4ED8", glyph: "Z" },
  "zai-coding-cn": { name: "Z.ai 编码 国内", group: "domestic", color: "#1D4ED8", glyph: "Z" }
};
var PROVIDER_GROUP_ORDER = ["domestic", "global", "gateway"];
var PROVIDER_GROUP_NAME = { domestic: "国内直连", global: "国际直连", gateway: "聚合与网关" };

function providerMetaOf(id) {
  var meta = PROVIDER_META[id];
  if (meta) return meta;
  var glyph = String(id || "?").replace(/[^a-zA-Z0-9]/g, "").slice(0, 2).toUpperCase();
  return { name: String(id || "未知提供商"), group: "global", color: "#7A7F8C", glyph: glyph || "?" };
}


// Real vendor marks (24x24 artwork from LobeHub AI icons + Simple Icons).
// Mono marks use `fill="currentColor"` and are tinted per brand; multi-colour
// marks carry their own fills. Keeping the markup inline (instead of remote
// <img src>) means the picker works offline and needs no CSP/img-src rule.
var PROVIDER_LOGO = {"azure-color":{"vb":"0 0 24 24","b":"<path d=\"M7.242 1.613A1.11 1.11 0 018.295.857h6.977L8.03 22.316a1.11 1.11 0 01-1.052.755h-5.43a1.11 1.11 0 01-1.053-1.466L7.242 1.613z\" fill=\"url(#azurecolor__lobe-icons-azure-0-_R_0_)\"></path><path d=\"M18.397 15.296H7.4a.51.51 0 00-.347.882l7.066 6.595c.206.192.477.298.758.298h6.226l-2.706-7.775z\" fill=\"#0078D4\"></path><path d=\"M15.272.857H7.497L0 23.071h7.775l1.596-4.73 5.068 4.73h6.665l-2.707-7.775h-7.998L15.272.857z\" fill=\"url(#azurecolor__lobe-icons-azure-1-_R_0_)\"></path><path d=\"M17.193 1.613a1.11 1.11 0 00-1.052-.756h-7.81.035c.477 0 .9.304 1.052.756l6.748 19.992a1.11 1.11 0 01-1.052 1.466h-.12 7.895a1.11 1.11 0 001.052-1.466L17.193 1.613z\" fill=\"url(#azurecolor__lobe-icons-azure-2-_R_0_)\"></path><defs><linearGradient gradientUnits=\"userSpaceOnUse\" id=\"azurecolor__lobe-icons-azure-0-_R_0_\" x1=\"8.247\" x2=\"1.002\" y1=\"1.626\" y2=\"23.03\"><stop stop-color=\"#114A8B\"></stop><stop offset=\"1\" stop-color=\"#0669BC\"></stop></linearGradient><linearGradient gradientUnits=\"userSpaceOnUse\" id=\"azurecolor__lobe-icons-azure-1-_R_0_\" x1=\"14.042\" x2=\"12.324\" y1=\"15.302\" y2=\"15.888\"><stop stop-opacity=\".3\"></stop><stop offset=\".071\" stop-opacity=\".2\"></stop><stop offset=\".321\" stop-opacity=\".1\"></stop><stop offset=\".623\" stop-opacity=\".05\"></stop><stop offset=\"1\" stop-opacity=\"0\"></stop></linearGradient><linearGradient gradientUnits=\"userSpaceOnUse\" id=\"azurecolor__lobe-icons-azure-2-_R_0_\" x1=\"12.841\" x2=\"20.793\" y1=\"1.626\" y2=\"22.814\"><stop stop-color=\"#3CCBF4\"></stop><stop offset=\"1\" stop-color=\"#2892DF\"></stop></linearGradient></defs>"},"baseten":{"vb":"0 0 24 24","b":"<path d=\"M2.316 4.8h14.682v4.8H7.31a.302.302 0 00-.308.3v4.2c0 .171.14.3.308.3h9.688v4.8h-4.686a.302.302 0 00-.308.3v4.2c0 .171.141.3.308.3h4.378a.297.297 0 00.308-.3v-4.5h4.694a.302.302 0 00.308-.3v-4.2c0-.171-.14-.3-.308-.3h-4.694V9.6h4.694A.302.302 0 0022 9.3V5.1c0-.171-.14-.3-.308-.3h-4.694V.3c0-.171-.14-.3-.308-.3H2.316A.31.31 0 002 .3v4.2c0 .171.14.3.316.3z\"></path>"},"bedrock-color":{"vb":"0 0 24 24","b":"<defs><linearGradient id=\"bedrockcolor__lobe-icons-bedrock-_R_0_\" x1=\"80%\" x2=\"20%\" y1=\"20%\" y2=\"80%\"><stop offset=\"0%\" stop-color=\"#6350FB\"></stop><stop offset=\"50%\" stop-color=\"#3D8FFF\"></stop><stop offset=\"100%\" stop-color=\"#9AD8F8\"></stop></linearGradient></defs><path d=\"M13.05 15.513h3.08c.214 0 .389.177.389.394v1.82a1.704 1.704 0 011.296 1.661c0 .943-.755 1.708-1.685 1.708-.931 0-1.686-.765-1.686-1.708 0-.807.554-1.484 1.297-1.662v-1.425h-2.69v4.663a.395.395 0 01-.188.338l-2.69 1.641a.385.385 0 01-.405-.002l-4.926-3.086a.395.395 0 01-.185-.336V16.3L2.196 14.87A.395.395 0 012 14.555L2 14.528V9.406c0-.14.073-.27.192-.34l2.465-1.462V4.448c0-.129.062-.249.165-.322l.021-.014L9.77 1.058a.385.385 0 01.407 0l2.69 1.675a.395.395 0 01.185.336V7.6h3.856V5.683a1.704 1.704 0 01-1.296-1.662c0-.943.755-1.708 1.685-1.708.931 0 1.685.765 1.685 1.708 0 .807-.553 1.484-1.296 1.662v2.311a.391.391 0 01-.389.394h-4.245v1.806h6.624a1.69 1.69 0 011.64-1.313c.93 0 1.685.764 1.685 1.707 0 .943-.754 1.708-1.685 1.708a1.69 1.69 0 01-1.64-1.314H13.05v1.937h4.953l.915 1.18a1.66 1.66 0 01.84-.227c.931 0 1.685.764 1.685 1.707 0 .943-.754 1.708-1.685 1.708-.93 0-1.685-.765-1.685-1.708 0-.346.102-.668.276-.937l-.724-.935H13.05v1.806zM9.973 1.856L7.93 3.122V6.09h-.778V3.604L5.435 4.669v2.945l2.11 1.36L9.712 7.61V5.334h.778V7.83c0 .136-.07.263-.184.335L7.963 9.638v2.081l1.422 1.009-.446.646-1.406-.998-1.53 1.005-.423-.66 1.605-1.055v-1.99L5.038 8.29l-2.26 1.34v1.676l1.972-1.189.398.677-2.37 1.429V14.3l2.166 1.258 2.27-1.368.397.677-2.176 1.311V19.3l1.876 1.175 2.365-1.426.398.678-2.017 1.216 1.918 1.201 2.298-1.403v-5.78l-4.758 2.893-.4-.675 5.158-3.136V3.289L9.972 1.856zM16.13 18.47a.913.913 0 00-.908.92c0 .507.406.918.908.918a.913.913 0 00.907-.919.913.913 0 00-.907-.92zm3.63-3.81a.913.913 0 00-.908.92c0 .508.406.92.907.92a.913.913 0 00.908-.92.913.913 0 00-.908-.92zm1.555-4.99a.913.913 0 00-.908.92c0 .507.407.918.908.918a.913.913 0 00.907-.919.913.913 0 00-.907-.92zM17.296 3.1a.913.913 0 00-.907.92c0 .508.406.92.907.92a.913.913 0 00.908-.92.913.913 0 00-.908-.92z\" fill=\"url(#bedrockcolor__lobe-icons-bedrock-_R_0_)\" fill-rule=\"nonzero\"></path>"},"cerebras-color":{"vb":"0 0 24 24","b":"<path clip-rule=\"evenodd\" d=\"M14.121 2.701a9.299 9.299 0 000 18.598V22.7c-5.91 0-10.7-4.791-10.7-10.701S8.21 1.299 14.12 1.299V2.7zm4.752 3.677A7.353 7.353 0 109.42 17.643l-.901 1.074a8.754 8.754 0 01-1.08-12.334 8.755 8.755 0 0112.335-1.08l-.901 1.075zm-2.255.844a5.407 5.407 0 00-5.048 9.563l-.656 1.24a6.81 6.81 0 016.358-12.043l-.654 1.24zM14.12 8.539a3.46 3.46 0 100 6.922v1.402a4.863 4.863 0 010-9.726v1.402z\" fill=\"#F15A29\" fill-rule=\"evenodd\"></path><path d=\"M15.407 10.836a2.24 2.24 0 00-.51-.409 1.084 1.084 0 00-.544-.152c-.255 0-.483.047-.684.14a1.58 1.58 0 00-.84.912c-.074.203-.11.416-.11.631 0 .218.036.43.11.631a1.594 1.594 0 00.84.913c.2.093.43.14.684.14.216 0 .417-.046.602-.135.188-.09.35-.225.475-.392l.928 1.006c-.14.14-.3.261-.482.363a3.367 3.367 0 01-1.083.38c-.17.026-.317.04-.44.04a3.315 3.315 0 01-1.182-.21 2.825 2.825 0 01-.961-.597 2.816 2.816 0 01-.644-.929 2.987 2.987 0 01-.238-1.21c0-.444.08-.847.238-1.21.15-.35.368-.666.643-.929.278-.261.605-.464.962-.596a3.315 3.315 0 011.182-.21c.355 0 .712.068 1.072.204.361.138.685.36.944.649l-.962.97z\"></path>"},"claude-color":{"vb":"0 0 24 24","b":"<path d=\"M4.709 15.955l4.72-2.647.08-.23-.08-.128H9.2l-.79-.048-2.698-.073-2.339-.097-2.266-.122-.571-.121L0 11.784l.055-.352.48-.321.686.06 1.52.103 2.278.158 1.652.097 2.449.255h.389l.055-.157-.134-.098-.103-.097-2.358-1.596-2.552-1.688-1.336-.972-.724-.491-.364-.462-.158-1.008.656-.722.881.06.225.061.893.686 1.908 1.476 2.491 1.833.365.304.145-.103.019-.073-.164-.274-1.355-2.446-1.446-2.49-.644-1.032-.17-.619a2.97 2.97 0 01-.104-.729L6.283.134 6.696 0l.996.134.42.364.62 1.414 1.002 2.229 1.555 3.03.456.898.243.832.091.255h.158V9.01l.128-1.706.237-2.095.23-2.695.08-.76.376-.91.747-.492.584.28.48.685-.067.444-.286 1.851-.559 2.903-.364 1.942h.212l.243-.242.985-1.306 1.652-2.064.73-.82.85-.904.547-.431h1.033l.76 1.129-.34 1.166-1.064 1.347-.881 1.142-1.264 1.7-.79 1.36.073.11.188-.02 2.856-.606 1.543-.28 1.841-.315.833.388.091.395-.328.807-1.969.486-2.309.462-3.439.813-.042.03.049.061 1.549.146.662.036h1.622l3.02.225.79.522.474.638-.079.485-1.215.62-1.64-.389-3.829-.91-1.312-.329h-.182v.11l1.093 1.068 2.006 1.81 2.509 2.33.127.578-.322.455-.34-.049-2.205-1.657-.851-.747-1.926-1.62h-.128v.17l.444.649 2.345 3.521.122 1.08-.17.353-.608.213-.668-.122-1.374-1.925-1.415-2.167-1.143-1.943-.14.08-.674 7.254-.316.37-.729.28-.607-.461-.322-.747.322-1.476.389-1.924.315-1.53.286-1.9.17-.632-.012-.042-.14.018-1.434 1.967-2.18 2.945-1.726 1.845-.414.164-.717-.37.067-.662.401-.589 2.388-3.036 1.44-1.882.93-1.086-.006-.158h-.055L4.132 18.56l-1.13.146-.487-.456.061-.746.231-.243 1.908-1.312-.006.006z\" fill=\"#D97757\" fill-rule=\"nonzero\"></path>"},"cloudflare":{"vb":"0 0 24 24","b":"<path d=\"M16.493 17.4c.135-.52.08-.983-.161-1.338-.215-.328-.592-.519-1.05-.519l-8.663-.109a.148.148 0 01-.135-.082c-.027-.054-.027-.109-.027-.163.027-.082.108-.164.189-.164l8.744-.11c1.05-.054 2.153-.9 2.556-1.937l.511-1.31c.027-.055.027-.11.027-.164C17.92 8.91 15.66 7 12.942 7c-2.503 0-4.628 1.638-5.381 3.903a2.432 2.432 0 00-1.803-.491c-1.21.109-2.153 1.092-2.287 2.32-.027.328 0 .628.054.9C1.56 13.688 0 15.326 0 17.319c0 .19.027.355.027.545 0 .082.08.137.161.137h15.983c.08 0 .188-.055.215-.164l.107-.437\"></path><path d=\"M19.238 11.75h-.242c-.054 0-.108.054-.135.109l-.35 1.2c-.134.52-.08.983.162 1.338.215.328.592.518 1.05.518l1.855.11c.054 0 .108.027.135.082.027.054.027.109.027.163-.027.082-.108.164-.188.164l-1.91.11c-1.05.054-2.153.9-2.557 1.937l-.134.355c-.027.055.026.137.107.137h6.592c.081 0 .162-.055.162-.137.107-.41.188-.846.188-1.31-.027-2.62-2.153-4.777-4.762-4.777\"></path>"},"deepseek-color":{"vb":"0 0 24 24","b":"<path d=\"M23.748 4.482c-.254-.124-.364.113-.512.234-.051.039-.094.09-.137.136-.372.397-.806.657-1.373.626-.829-.046-1.537.214-2.163.848-.133-.782-.575-1.248-1.247-1.548-.352-.156-.708-.311-.955-.65-.172-.241-.219-.51-.305-.774-.055-.16-.11-.323-.293-.35-.2-.031-.278.136-.356.276-.313.572-.434 1.202-.422 1.84.027 1.436.633 2.58 1.838 3.393.137.093.172.187.129.323-.082.28-.18.552-.266.833-.055.179-.137.217-.329.14a5.526 5.526 0 01-1.736-1.18c-.857-.828-1.631-1.742-2.597-2.458a11.365 11.365 0 00-.689-.471c-.985-.957.13-1.743.388-1.836.27-.098.093-.432-.779-.428-.872.004-1.67.295-2.687.684a3.055 3.055 0 01-.465.137 9.597 9.597 0 00-2.883-.102c-1.885.21-3.39 1.102-4.497 2.623C.082 8.606-.231 10.684.152 12.85c.403 2.284 1.569 4.175 3.36 5.653 1.858 1.533 3.997 2.284 6.438 2.14 1.482-.085 3.133-.284 4.994-1.86.47.234.962.327 1.78.397.63.059 1.236-.03 1.705-.128.735-.156.684-.837.419-.961-2.155-1.004-1.682-.595-2.113-.926 1.096-1.296 2.746-2.642 3.392-7.003.05-.347.007-.565 0-.845-.004-.17.035-.237.23-.256a4.173 4.173 0 001.545-.475c1.396-.763 1.96-2.015 2.093-3.517.02-.23-.004-.467-.247-.588zM11.581 18c-2.089-1.642-3.102-2.183-3.52-2.16-.392.024-.321.471-.235.763.09.288.207.486.371.739.114.167.192.416-.113.603-.673.416-1.842-.14-1.897-.167-1.361-.802-2.5-1.86-3.301-3.307-.774-1.393-1.224-2.887-1.298-4.482-.02-.386.093-.522.477-.592a4.696 4.696 0 011.529-.039c2.132.312 3.946 1.265 5.468 2.774.868.86 1.525 1.887 2.202 2.891.72 1.066 1.494 2.082 2.48 2.914.348.292.625.514.891.677-.802.09-2.14.11-3.054-.614zm1-6.44a.306.306 0 01.415-.287.302.302 0 01.2.288.306.306 0 01-.31.307.303.303 0 01-.304-.308zm3.11 1.596c-.2.081-.399.151-.59.16a1.245 1.245 0 01-.798-.254c-.274-.23-.47-.358-.552-.758a1.73 1.73 0 01.016-.588c.07-.327-.008-.537-.239-.727-.187-.156-.426-.199-.688-.199a.559.559 0 01-.254-.078c-.11-.054-.2-.19-.114-.358.028-.054.16-.186.192-.21.356-.202.767-.136 1.146.016.352.144.618.408 1.001.782.391.451.462.576.685.914.176.265.336.537.445.848.067.195-.019.354-.25.452z\" fill=\"#4D6BFE\"></path>"},"fireworks-color":{"vb":"0 0 24 24","b":"<path clip-rule=\"evenodd\" d=\"M14.8 5l-2.801 6.795L9.195 5H7.397l3.072 7.428a1.64 1.64 0 003.038.002L16.598 5H14.8zm1.196 10.352l5.124-5.244-.699-1.669-5.596 5.739a1.664 1.664 0 00-.343 1.807 1.642 1.642 0 001.516 1.012L16 17l8-.02-.699-1.669-7.303.041h-.002zM2.88 10.104l.699-1.669 5.596 5.739c.468.479.603 1.189.343 1.807a1.643 1.643 0 01-1.516 1.012l-8-.018-.002.002.699-1.669 7.303.042-5.122-5.246z\" fill=\"#5019C5\" fill-rule=\"evenodd\"></path>"},"gemini-color":{"vb":"0 0 24 24","b":"<path d=\"M20.616 10.835a14.147 14.147 0 01-4.45-3.001 14.111 14.111 0 01-3.678-6.452.503.503 0 00-.975 0 14.134 14.134 0 01-3.679 6.452 14.155 14.155 0 01-4.45 3.001c-.65.28-1.318.505-2.002.678a.502.502 0 000 .975c.684.172 1.35.397 2.002.677a14.147 14.147 0 014.45 3.001 14.112 14.112 0 013.679 6.453.502.502 0 00.975 0c.172-.685.397-1.351.677-2.003a14.145 14.145 0 013.001-4.45 14.113 14.113 0 016.453-3.678.503.503 0 000-.975 13.245 13.245 0 01-2.003-.678z\" fill=\"#3186FF\"></path><path d=\"M20.616 10.835a14.147 14.147 0 01-4.45-3.001 14.111 14.111 0 01-3.678-6.452.503.503 0 00-.975 0 14.134 14.134 0 01-3.679 6.452 14.155 14.155 0 01-4.45 3.001c-.65.28-1.318.505-2.002.678a.502.502 0 000 .975c.684.172 1.35.397 2.002.677a14.147 14.147 0 014.45 3.001 14.112 14.112 0 013.679 6.453.502.502 0 00.975 0c.172-.685.397-1.351.677-2.003a14.145 14.145 0 013.001-4.45 14.113 14.113 0 016.453-3.678.503.503 0 000-.975 13.245 13.245 0 01-2.003-.678z\" fill=\"url(#geminicolor__lobe-icons-gemini-0-_R_0_)\"></path><path d=\"M20.616 10.835a14.147 14.147 0 01-4.45-3.001 14.111 14.111 0 01-3.678-6.452.503.503 0 00-.975 0 14.134 14.134 0 01-3.679 6.452 14.155 14.155 0 01-4.45 3.001c-.65.28-1.318.505-2.002.678a.502.502 0 000 .975c.684.172 1.35.397 2.002.677a14.147 14.147 0 014.45 3.001 14.112 14.112 0 013.679 6.453.502.502 0 00.975 0c.172-.685.397-1.351.677-2.003a14.145 14.145 0 013.001-4.45 14.113 14.113 0 016.453-3.678.503.503 0 000-.975 13.245 13.245 0 01-2.003-.678z\" fill=\"url(#geminicolor__lobe-icons-gemini-1-_R_0_)\"></path><path d=\"M20.616 10.835a14.147 14.147 0 01-4.45-3.001 14.111 14.111 0 01-3.678-6.452.503.503 0 00-.975 0 14.134 14.134 0 01-3.679 6.452 14.155 14.155 0 01-4.45 3.001c-.65.28-1.318.505-2.002.678a.502.502 0 000 .975c.684.172 1.35.397 2.002.677a14.147 14.147 0 014.45 3.001 14.112 14.112 0 013.679 6.453.502.502 0 00.975 0c.172-.685.397-1.351.677-2.003a14.145 14.145 0 013.001-4.45 14.113 14.113 0 016.453-3.678.503.503 0 000-.975 13.245 13.245 0 01-2.003-.678z\" fill=\"url(#geminicolor__lobe-icons-gemini-2-_R_0_)\"></path><defs><linearGradient gradientUnits=\"userSpaceOnUse\" id=\"geminicolor__lobe-icons-gemini-0-_R_0_\" x1=\"7\" x2=\"11\" y1=\"15.5\" y2=\"12\"><stop stop-color=\"#08B962\"></stop><stop offset=\"1\" stop-color=\"#08B962\" stop-opacity=\"0\"></stop></linearGradient><linearGradient gradientUnits=\"userSpaceOnUse\" id=\"geminicolor__lobe-icons-gemini-1-_R_0_\" x1=\"8\" x2=\"11.5\" y1=\"5.5\" y2=\"11\"><stop stop-color=\"#F94543\"></stop><stop offset=\"1\" stop-color=\"#F94543\" stop-opacity=\"0\"></stop></linearGradient><linearGradient gradientUnits=\"userSpaceOnUse\" id=\"geminicolor__lobe-icons-gemini-2-_R_0_\" x1=\"3.5\" x2=\"17.5\" y1=\"13.5\" y2=\"12\"><stop stop-color=\"#FABC12\"></stop><stop offset=\".46\" stop-color=\"#FABC12\" stop-opacity=\"0\"></stop></linearGradient></defs>"},"githubcopilot":{"vb":"0 0 24 24","b":"<path d=\"M19.245 5.364c1.322 1.36 1.877 3.216 2.11 5.817.622 0 1.2.135 1.592.654l.73.964c.21.278.323.61.323.955v2.62c0 .339-.173.669-.453.868C20.239 19.602 16.157 21.5 12 21.5c-4.6 0-9.205-2.583-11.547-4.258-.28-.2-.452-.53-.453-.868v-2.62c0-.345.113-.679.321-.956l.73-.963c.392-.517.974-.654 1.593-.654l.029-.297c.25-2.446.81-4.213 2.082-5.52 2.461-2.54 5.71-2.851 7.146-2.864h.198c1.436.013 4.685.323 7.146 2.864zm-7.244 4.328c-.284 0-.613.016-.962.05-.123.447-.305.85-.57 1.108-1.05 1.023-2.316 1.18-2.994 1.18-.638 0-1.306-.13-1.851-.464-.516.165-1.012.403-1.044.996a65.882 65.882 0 00-.063 2.884l-.002.48c-.002.563-.005 1.126-.013 1.69.002.326.204.63.51.765 2.482 1.102 4.83 1.657 6.99 1.657 2.156 0 4.504-.555 6.985-1.657a.854.854 0 00.51-.766c.03-1.682.006-3.372-.076-5.053-.031-.596-.528-.83-1.046-.996-.546.333-1.212.464-1.85.464-.677 0-1.942-.157-2.993-1.18-.266-.258-.447-.661-.57-1.108-.32-.032-.64-.049-.96-.05zm-2.525 4.013c.539 0 .976.426.976.95v1.753c0 .525-.437.95-.976.95a.964.964 0 01-.976-.95v-1.752c0-.525.437-.951.976-.951zm5 0c.539 0 .976.426.976.95v1.753c0 .525-.437.95-.976.95a.964.964 0 01-.976-.95v-1.752c0-.525.437-.951.976-.951zM7.635 5.087c-1.05.102-1.935.438-2.385.906-.975 1.037-.765 3.668-.21 4.224.405.394 1.17.657 1.995.657h.09c.649-.013 1.785-.176 2.73-1.11.435-.41.705-1.433.675-2.47-.03-.834-.27-1.52-.63-1.813-.39-.336-1.275-.482-2.265-.394zm6.465.394c-.36.292-.6.98-.63 1.813-.03 1.037.24 2.06.675 2.47.968.957 2.136 1.104 2.776 1.11h.044c.825 0 1.59-.263 1.995-.657.555-.556.765-3.187-.21-4.224-.45-.468-1.335-.804-2.385-.906-.99-.088-1.875.058-2.265.394zM12 7.615c-.24 0-.525.015-.84.044.03.16.045.336.06.526l-.001.159a2.94 2.94 0 01-.014.25c.225-.022.425-.027.612-.028h.366c.187 0 .387.006.612.028-.015-.146-.015-.277-.015-.409.015-.19.03-.365.06-.526a9.29 9.29 0 00-.84-.044z\"></path>"},"grok":{"vb":"0 0 24 24","b":"<path d=\"M9.27 15.29l7.978-5.897c.391-.29.95-.177 1.137.272.98 2.369.542 5.215-1.41 7.169-1.951 1.954-4.667 2.382-7.149 1.406l-2.711 1.257c3.889 2.661 8.611 2.003 11.562-.953 2.341-2.344 3.066-5.539 2.388-8.42l.006.007c-.983-4.232.242-5.924 2.75-9.383.06-.082.12-.164.179-.248l-3.301 3.305v-.01L9.267 15.292M7.623 16.723c-2.792-2.67-2.31-6.801.071-9.184 1.761-1.763 4.647-2.483 7.166-1.425l2.705-1.25a7.808 7.808 0 00-1.829-1A8.975 8.975 0 005.984 5.83c-2.533 2.536-3.33 6.436-1.962 9.764 1.022 2.487-.653 4.246-2.34 6.022-.599.63-1.199 1.259-1.682 1.925l7.62-6.815\"></path>"},"groq":{"vb":"0 0 24 24","b":"<path d=\"M12.036 2c-3.853-.035-7 3-7.036 6.781-.035 3.782 3.055 6.872 6.908 6.907h2.42v-2.566h-2.292c-2.407.028-4.38-1.866-4.408-4.23-.029-2.362 1.901-4.298 4.308-4.326h.1c2.407 0 4.358 1.915 4.365 4.278v6.305c0 2.342-1.944 4.25-4.323 4.279a4.375 4.375 0 01-3.033-1.252l-1.851 1.818A7 7 0 0012.029 22h.092c3.803-.056 6.858-3.083 6.879-6.816v-6.5C18.907 4.963 15.817 2 12.036 2z\"></path>"},"huggingface-color":{"vb":"0 0 24 24","b":"<path d=\"M2.25 11.535c0-3.407 1.847-6.554 4.844-8.258a9.822 9.822 0 019.687 0c2.997 1.704 4.844 4.851 4.844 8.258 0 5.266-4.337 9.535-9.687 9.535S2.25 16.8 2.25 11.535z\" fill=\"#FF9D0B\"></path><path d=\"M11.938 20.086c4.797 0 8.687-3.829 8.687-8.551 0-4.722-3.89-8.55-8.687-8.55-4.798 0-8.688 3.828-8.688 8.55 0 4.722 3.89 8.55 8.688 8.55z\" fill=\"#FFD21E\"></path><path d=\"M11.875 15.113c2.457 0 3.25-2.156 3.25-3.263 0-.576-.393-.394-1.023-.089-.582.283-1.365.675-2.224.675-1.798 0-3.25-1.693-3.25-.586 0 1.107.79 3.263 3.25 3.263h-.003z\" fill=\"#FF323D\"></path><path d=\"M14.76 9.21c.32.108.445.753.767.585.447-.233.707-.708.659-1.204a1.235 1.235 0 00-.879-1.059 1.262 1.262 0 00-1.33.394c-.322.384-.377.92-.14 1.36.153.283.638-.177.925-.079l-.002.003zm-5.887 0c-.32.108-.448.753-.768.585a1.226 1.226 0 01-.658-1.204c.048-.495.395-.913.878-1.059a1.262 1.262 0 011.33.394c.322.384.377.92.14 1.36-.152.283-.64-.177-.925-.079l.003.003zm1.12 5.34a2.166 2.166 0 011.325-1.106c.07-.02.144.06.219.171l.192.306c.069.1.139.175.209.175.074 0 .15-.074.223-.172l.205-.302c.08-.11.157-.188.234-.165.537.168.986.536 1.25 1.026.932-.724 1.275-1.905 1.275-2.633 0-.508-.306-.426-.81-.19l-.616.296c-.52.24-1.148.48-1.824.48-.676 0-1.302-.24-1.823-.48l-.589-.283c-.52-.248-.838-.342-.838.177 0 .703.32 1.831 1.187 2.56l.18.14z\" fill=\"#3A3B45\"></path><path d=\"M17.812 10.366a.806.806 0 00.813-.8c0-.441-.364-.8-.813-.8a.806.806 0 00-.812.8c0 .442.364.8.812.8zm-11.624 0a.806.806 0 00.812-.8c0-.441-.364-.8-.812-.8a.806.806 0 00-.813.8c0 .442.364.8.813.8zM4.515 13.073c-.405 0-.765.162-1.017.46a1.455 1.455 0 00-.333.925 1.801 1.801 0 00-.485-.074c-.387 0-.737.146-.985.409a1.41 1.41 0 00-.2 1.722 1.302 1.302 0 00-.447.694c-.06.222-.12.69.2 1.166a1.267 1.267 0 00-.093 1.236c.238.533.81.958 1.89 1.405l.24.096c.768.3 1.473.492 1.478.494.89.243 1.808.375 2.732.394 1.465 0 2.513-.443 3.115-1.314.93-1.342.842-2.575-.274-3.763l-.151-.154c-.692-.684-1.155-1.69-1.25-1.912-.195-.655-.71-1.383-1.562-1.383-.46.007-.889.233-1.15.605-.25-.31-.495-.553-.715-.694a1.87 1.87 0 00-.993-.312zm14.97 0c.405 0 .767.162 1.017.46.216.262.333.588.333.925.158-.047.322-.071.487-.074.388 0 .738.146.985.409a1.41 1.41 0 01.2 1.722c.22.178.377.422.445.694.06.222.12.69-.2 1.166.244.37.279.836.093 1.236-.238.533-.81.958-1.889 1.405l-.239.096c-.77.3-1.475.492-1.48.494-.89.243-1.808.375-2.732.394-1.465 0-2.513-.443-3.115-1.314-.93-1.342-.842-2.575.274-3.763l.151-.154c.695-.684 1.157-1.69 1.252-1.912.195-.655.708-1.383 1.56-1.383.46.007.889.233 1.15.605.25-.31.495-.553.718-.694.244-.162.523-.265.814-.3l.176-.012z\" fill=\"#FF9D0B\"></path><path d=\"M9.785 20.132c.688-.994.638-1.74-.305-2.667-.945-.928-1.495-2.288-1.495-2.288s-.205-.788-.672-.714c-.468.074-.81 1.25.17 1.971.977.721-.195 1.21-.573.534-.375-.677-1.405-2.416-1.94-2.751-.532-.332-.907-.148-.782.541.125.687 2.357 2.35 2.14 2.707-.218.362-.983-.42-.983-.42S2.953 14.9 2.43 15.46c-.52.558.398 1.026 1.7 1.803 1.308.778 1.41.985 1.225 1.28-.187.295-3.07-2.1-3.34-1.083-.27 1.011 2.943 1.304 2.745 2.006-.2.7-2.265-1.324-2.685-.537-.425.79 2.913 1.718 2.94 1.725 1.075.276 3.813.859 4.77-.522zm4.432 0c-.687-.994-.64-1.74.305-2.667.943-.928 1.493-2.288 1.493-2.288s.205-.788.675-.714c.465.074.807 1.25-.17 1.971-.98.721.195 1.21.57.534.377-.677 1.407-2.416 1.94-2.751.532-.332.91-.148.782.541-.125.687-2.355 2.35-2.137 2.707.215.362.98-.42.98-.42S21.05 14.9 21.57 15.46c.52.558-.395 1.026-1.7 1.803-1.308.778-1.408.985-1.225 1.28.187.295 3.07-2.1 3.34-1.083.27 1.011-2.94 1.304-2.743 2.006.2.7 2.263-1.324 2.685-.537.423.79-2.912 1.718-2.94 1.725-1.077.276-3.815.859-4.77-.522z\" fill=\"#FFD21E\"></path>"},"kimi-color":{"vb":"0 0 24 24","b":"<path d=\"M21.846 0a1.923 1.923 0 110 3.846H20.15a.226.226 0 01-.227-.226V1.923C19.923.861 20.784 0 21.846 0z\" fill=\"#1783FF\"></path><path d=\"M11.065 11.199l7.257-7.2c.137-.136.06-.41-.116-.41H14.3a.164.164 0 00-.117.051l-7.82 7.756c-.122.12-.302.013-.302-.179V3.82c0-.127-.083-.23-.185-.23H3.186c-.103 0-.186.103-.186.23V19.77c0 .128.083.23.186.23h2.69c.103 0 .186-.102.186-.23v-3.25c0-.069.025-.135.069-.178l2.424-2.406a.158.158 0 01.205-.023l6.484 4.772a7.677 7.677 0 003.453 1.283c.108.012.2-.095.2-.23v-3.06c0-.117-.07-.212-.164-.227a5.028 5.028 0 01-2.027-.807l-5.613-4.064c-.117-.078-.132-.279-.028-.381z\" fill=\"currentColor\"></path>"},"ling":{"vb":"0 0 24 24","b":"<path d=\"M9.561 0.074a0.46 0.46 0 0 1 0.517 0.011l2.848 1.357a0.222 0.222 0 0 1-0.033 0.374C9.008 3.93 6.663 5.994 5.43 7.997c-0.798 1.296-2.264 4.83-0.937 8.02 1.375 3.301 4.49 4.493 6.797 4.493 1.743 0 2.927-0.522 4.13-1.334 3.262-2.204 3.638-6.503 1.21-9.46a10 10 0 0 1 2.2 2.902 6.5 6.5 0 0 0-0.72-1.664c-0.72-1.176-1.688-2.163-3.056-2.849-3.045-1.526-9.397-0.79-10.397 5.78 0.1-4.557 3.127-7.416 5.868-8.3a9.7 9.7 0 0 1 4.654-0.314c2.029-1.639 4.272-2.376 5.075-2.601a0.53 0.53 0 0 1 0.522 0.137c0.23 0.23 0.63 0.632 1.142 1.135h0.003c0.152 0.15 0.073 0.41-0.138 0.45-1.974 0.38-3.322 0.755-4.746 1.412 1.727 0.698 3.206 1.92 4.108 3.606a0.367 0.367 0 0 1-0.199 0.52l-1.207 0.437c1.061 1.8 1.334 4.006 0.813 6.266-0.884 3.843-3.845 6.562-7.626 7.209a9.5 9.5 0 0 1-1.756 0.157 0.37 0.37 0 0 1-0.363-0.341 0.36 0.36 0 0 1-0.043-0.245l0.231-1.295c-1.055-0.074-2.045-0.248-3.036-0.648C2.077 19.094 1.46 13.297 2.304 9.785 3.4 5.23 6.766 1.78 9.561 0.074\"></path>"},"meta-color":{"vb":"0 0 24 24","b":"<path d=\"M6.897 4h-.024l-.031 2.615h.022c1.715 0 3.046 1.357 5.94 6.246l.175.297.012.02 1.62-2.438-.012-.019a48.763 48.763 0 00-1.098-1.716 28.01 28.01 0 00-1.175-1.629C10.413 4.932 8.812 4 6.896 4z\" fill=\"url(#metacolor__lobe-icons-meta-0-_R_0_)\"></path><path d=\"M6.873 4C4.95 4.01 3.247 5.258 2.02 7.17a4.352 4.352 0 00-.01.017l2.254 1.231.011-.017c.718-1.083 1.61-1.774 2.568-1.785h.021L6.896 4h-.023z\" fill=\"url(#metacolor__lobe-icons-meta-1-_R_0_)\"></path><path d=\"M2.019 7.17l-.011.017C1.2 8.447.598 9.995.274 11.664l-.005.022 2.534.6.004-.022c.27-1.467.786-2.828 1.456-3.845l.011-.017L2.02 7.17z\" fill=\"url(#metacolor__lobe-icons-meta-2-_R_0_)\"></path><path d=\"M2.807 12.264l-2.533-.6-.005.022c-.177.918-.267 1.851-.269 2.786v.023l2.598.233v-.023a12.591 12.591 0 01.21-2.44z\" fill=\"url(#metacolor__lobe-icons-meta-3-_R_0_)\"></path><path d=\"M2.677 15.537a5.462 5.462 0 01-.079-.813v-.022L0 14.468v.024a8.89 8.89 0 00.146 1.652l2.535-.585a4.106 4.106 0 01-.004-.022z\" fill=\"url(#metacolor__lobe-icons-meta-4-_R_0_)\"></path><path d=\"M3.27 16.89c-.284-.31-.484-.756-.589-1.328l-.004-.021-2.535.585.004.021c.192 1.01.568 1.85 1.106 2.487l.014.017 2.018-1.745a2.106 2.106 0 01-.015-.016z\" fill=\"url(#metacolor__lobe-icons-meta-5-_R_0_)\"></path><path d=\"M10.78 9.654c-1.528 2.35-2.454 3.825-2.454 3.825-2.035 3.2-2.739 3.917-3.871 3.917a1.545 1.545 0 01-1.186-.508l-2.017 1.744.014.017C2.01 19.518 3.058 20 4.356 20c1.963 0 3.374-.928 5.884-5.33l1.766-3.13a41.283 41.283 0 00-1.227-1.886z\" fill=\"#0082FB\"></path><path d=\"M13.502 5.946l-.016.016c-.4.43-.786.908-1.16 1.416.378.483.768 1.024 1.175 1.63.48-.743.928-1.345 1.367-1.807l.016-.016-1.382-1.24z\" fill=\"url(#metacolor__lobe-icons-meta-6-_R_0_)\"></path><path d=\"M20.918 5.713C19.853 4.633 18.583 4 17.225 4c-1.432 0-2.637.787-3.723 1.944l-.016.016 1.382 1.24.016-.017c.715-.747 1.408-1.12 2.176-1.12.826 0 1.6.39 2.27 1.075l.015.016 1.589-1.425-.016-.016z\" fill=\"#0082FB\"></path><path d=\"M23.998 14.125c-.06-3.467-1.27-6.566-3.064-8.396l-.016-.016-1.588 1.424.015.016c1.35 1.392 2.277 3.98 2.361 6.971v.023h2.292v-.022z\" fill=\"url(#metacolor__lobe-icons-meta-7-_R_0_)\"></path><path d=\"M23.998 14.15v-.023h-2.292v.022c.004.14.006.282.006.424 0 .815-.121 1.474-.368 1.95l-.011.022 1.708 1.782.013-.02c.62-.96.946-2.293.946-3.91 0-.083 0-.165-.002-.247z\" fill=\"url(#metacolor__lobe-icons-meta-8-_R_0_)\"></path><path d=\"M21.344 16.52l-.011.02c-.214.402-.519.67-.917.787l.778 2.462a3.493 3.493 0 00.438-.182 3.558 3.558 0 001.366-1.218l.044-.065.012-.02-1.71-1.784z\" fill=\"url(#metacolor__lobe-icons-meta-9-_R_0_)\"></path><path d=\"M19.92 17.393c-.262 0-.492-.039-.718-.14l-.798 2.522c.449.153.927.222 1.46.222.492 0 .943-.073 1.352-.215l-.78-2.462c-.167.05-.341.075-.517.073z\" fill=\"url(#metacolor__lobe-icons-meta-10-_R_0_)\"></path><path d=\"M18.323 16.534l-.014-.017-1.836 1.914.016.017c.637.682 1.246 1.105 1.937 1.337l.797-2.52c-.291-.125-.573-.353-.9-.731z\" fill=\"url(#metacolor__lobe-icons-meta-11-_R_0_)\"></path><path d=\"M18.309 16.515c-.55-.642-1.232-1.712-2.303-3.44l-1.396-2.336-.011-.02-1.62 2.438.012.02.989 1.668c.959 1.61 1.74 2.774 2.493 3.585l.016.016 1.834-1.914a2.353 2.353 0 01-.014-.017z\" fill=\"url(#metacolor__lobe-icons-meta-12-_R_0_)\"></path><defs><linearGradient id=\"metacolor__lobe-icons-meta-0-_R_0_\" x1=\"75.897%\" x2=\"26.312%\" y1=\"89.199%\" y2=\"12.194%\"><stop offset=\".06%\" stop-color=\"#0867DF\"></stop><stop offset=\"45.39%\" stop-color=\"#0668E1\"></stop><stop offset=\"85.91%\" stop-color=\"#0064E0\"></stop></linearGradient><linearGradient id=\"metacolor__lobe-icons-meta-1-_R_0_\" x1=\"21.67%\" x2=\"97.068%\" y1=\"75.874%\" y2=\"23.985%\"><stop offset=\"13.23%\" stop-color=\"#0064DF\"></stop><stop offset=\"99.88%\" stop-color=\"#0064E0\"></stop></linearGradient><linearGradient id=\"metacolor__lobe-icons-meta-2-_R_0_\" x1=\"38.263%\" x2=\"60.895%\" y1=\"89.127%\" y2=\"16.131%\"><stop offset=\"1.47%\" stop-color=\"#0072EC\"></stop><stop offset=\"68.81%\" stop-color=\"#0064DF\"></stop></linearGradient><linearGradient id=\"metacolor__lobe-icons-meta-3-_R_0_\" x1=\"47.032%\" x2=\"52.15%\" y1=\"90.19%\" y2=\"15.745%\"><stop offset=\"7.31%\" stop-color=\"#007CF6\"></stop><stop offset=\"99.43%\" stop-color=\"#0072EC\"></stop></linearGradient><linearGradient id=\"metacolor__lobe-icons-meta-4-_R_0_\" x1=\"52.155%\" x2=\"47.591%\" y1=\"58.301%\" y2=\"37.004%\"><stop offset=\"7.31%\" stop-color=\"#007FF9\"></stop><stop offset=\"100%\" stop-color=\"#007CF6\"></stop></linearGradient><linearGradient id=\"metacolor__lobe-icons-meta-5-_R_0_\" x1=\"37.689%\" x2=\"61.961%\" y1=\"12.502%\" y2=\"63.624%\"><stop offset=\"7.31%\" stop-color=\"#007FF9\"></stop><stop offset=\"100%\" stop-color=\"#0082FB\"></stop></linearGradient><linearGradient id=\"metacolor__lobe-icons-meta-6-_R_0_\" x1=\"34.808%\" x2=\"62.313%\" y1=\"68.859%\" y2=\"23.174%\"><stop offset=\"27.99%\" stop-color=\"#007FF8\"></stop><stop offset=\"91.41%\" stop-color=\"#0082FB\"></stop></linearGradient><linearGradient id=\"metacolor__lobe-icons-meta-7-_R_0_\" x1=\"43.762%\" x2=\"57.602%\" y1=\"6.235%\" y2=\"98.514%\"><stop offset=\"0%\" stop-color=\"#0082FB\"></stop><stop offset=\"99.95%\" stop-color=\"#0081FA\"></stop></linearGradient><linearGradient id=\"metacolor__lobe-icons-meta-8-_R_0_\" x1=\"60.055%\" x2=\"39.88%\" y1=\"4.661%\" y2=\"69.077%\"><stop offset=\"6.19%\" stop-color=\"#0081FA\"></stop><stop offset=\"100%\" stop-color=\"#0080F9\"></stop></linearGradient><linearGradient id=\"metacolor__lobe-icons-meta-9-_R_0_\" x1=\"30.282%\" x2=\"61.081%\" y1=\"59.32%\" y2=\"33.244%\"><stop offset=\"0%\" stop-color=\"#027AF3\"></stop><stop offset=\"100%\" stop-color=\"#0080F9\"></stop></linearGradient><linearGradient id=\"metacolor__lobe-icons-meta-10-_R_0_\" x1=\"20.433%\" x2=\"82.112%\" y1=\"50.001%\" y2=\"50.001%\"><stop offset=\"0%\" stop-color=\"#0377EF\"></stop><stop offset=\"99.94%\" stop-color=\"#0279F1\"></stop></linearGradient><linearGradient id=\"metacolor__lobe-icons-meta-11-_R_0_\" x1=\"40.303%\" x2=\"72.394%\" y1=\"35.298%\" y2=\"57.811%\"><stop offset=\".19%\" stop-color=\"#0471E9\"></stop><stop offset=\"100%\" stop-color=\"#0377EF\"></stop></linearGradient><linearGradient id=\"metacolor__lobe-icons-meta-12-_R_0_\" x1=\"32.254%\" x2=\"68.003%\" y1=\"19.719%\" y2=\"84.908%\"><stop offset=\"27.65%\" stop-color=\"#0867DF\"></stop><stop offset=\"100%\" stop-color=\"#0471E9\"></stop></linearGradient></defs>"},"minimax-color":{"vb":"0 0 24 24","b":"<defs><linearGradient id=\"minimaxcolor__lobe-icons-minimax-_R_0_\" x1=\"0%\" x2=\"100.182%\" y1=\"50.057%\" y2=\"50.057%\"><stop offset=\"0%\" stop-color=\"#E2167E\"></stop><stop offset=\"100%\" stop-color=\"#FE603C\"></stop></linearGradient></defs><path d=\"M16.278 2c1.156 0 2.093.927 2.093 2.07v12.501a.74.74 0 00.744.709.74.74 0 00.743-.709V9.099a2.06 2.06 0 012.071-2.049A2.06 2.06 0 0124 9.1v6.561a.649.649 0 01-.652.645.649.649 0 01-.653-.645V9.1a.762.762 0 00-.766-.758.762.762 0 00-.766.758v7.472a2.037 2.037 0 01-2.048 2.026 2.037 2.037 0 01-2.048-2.026v-12.5a.785.785 0 00-.788-.753.785.785 0 00-.789.752l-.001 15.904A2.037 2.037 0 0113.441 22a2.037 2.037 0 01-2.048-2.026V18.04c0-.356.292-.645.652-.645.36 0 .652.289.652.645v1.934c0 .263.142.506.372.638.23.131.514.131.744 0a.734.734 0 00.372-.638V4.07c0-1.143.937-2.07 2.093-2.07zm-5.674 0c1.156 0 2.093.927 2.093 2.07v11.523a.648.648 0 01-.652.645.648.648 0 01-.652-.645V4.07a.785.785 0 00-.789-.78.785.785 0 00-.789.78v14.013a2.06 2.06 0 01-2.07 2.048 2.06 2.06 0 01-2.071-2.048V9.1a.762.762 0 00-.766-.758.762.762 0 00-.766.758v3.8a2.06 2.06 0 01-2.071 2.049A2.06 2.06 0 010 12.9v-1.378c0-.357.292-.646.652-.646.36 0 .653.29.653.646V12.9c0 .418.343.757.766.757s.766-.339.766-.757V9.099a2.06 2.06 0 012.07-2.048 2.06 2.06 0 012.071 2.048v8.984c0 .419.343.758.767.758.423 0 .766-.339.766-.758V4.07c0-1.143.937-2.07 2.093-2.07z\" fill=\"url(#minimaxcolor__lobe-icons-minimax-_R_0_)\" fill-rule=\"nonzero\"></path>"},"mistral-color":{"vb":"0 0 24 24","b":"<path d=\"M3.428 3.4h3.429v3.428H3.428V3.4zm13.714 0h3.43v3.428h-3.43V3.4z\" fill=\"gold\"></path><path d=\"M3.428 6.828h6.857v3.429H3.429V6.828zm10.286 0h6.857v3.429h-6.857V6.828z\" fill=\"#FFAF00\"></path><path d=\"M3.428 10.258h17.144v3.428H3.428v-3.428z\" fill=\"#FF8205\"></path><path d=\"M3.428 13.686h3.429v3.428H3.428v-3.428zm6.858 0h3.429v3.428h-3.429v-3.428zm6.856 0h3.43v3.428h-3.43v-3.428z\" fill=\"#FA500F\"></path><path d=\"M0 17.114h10.286v3.429H0v-3.429zm13.714 0H24v3.429H13.714v-3.429z\" fill=\"#E10500\"></path>"},"moonshot":{"vb":"0 0 24 24","b":"<path d=\"M1.052 16.916l9.539 2.552a21.007 21.007 0 00.06 2.033l5.956 1.593a11.997 11.997 0 01-5.586.865l-.18-.016-.044-.004-.084-.009-.094-.01a11.605 11.605 0 01-.157-.02l-.107-.014-.11-.016a11.962 11.962 0 01-.32-.051l-.042-.008-.075-.013-.107-.02-.07-.015-.093-.019-.075-.016-.095-.02-.097-.023-.094-.022-.068-.017-.088-.022-.09-.024-.095-.025-.082-.023-.109-.03-.062-.02-.084-.025-.093-.028-.105-.034-.058-.019-.08-.026-.09-.031-.066-.024a6.293 6.293 0 01-.044-.015l-.068-.025-.101-.037-.057-.022-.08-.03-.087-.035-.088-.035-.079-.032-.095-.04-.063-.028-.063-.027a5.655 5.655 0 01-.041-.018l-.066-.03-.103-.047-.052-.024-.096-.046-.062-.03-.084-.04-.086-.044-.093-.047-.052-.027-.103-.055-.057-.03-.058-.032a6.49 6.49 0 01-.046-.026l-.094-.053-.06-.034-.051-.03-.072-.041-.082-.05-.093-.056-.052-.032-.084-.053-.061-.039-.079-.05-.07-.047-.053-.035a7.785 7.785 0 01-.054-.036l-.044-.03-.044-.03a6.066 6.066 0 01-.04-.028l-.057-.04-.076-.054-.069-.05-.074-.054-.056-.042-.076-.057-.076-.059-.086-.067-.045-.035-.064-.052-.074-.06-.089-.073-.046-.039-.046-.039a7.516 7.516 0 01-.043-.037l-.045-.04-.061-.053-.07-.062-.068-.06-.062-.058-.067-.062-.053-.05-.088-.084a13.28 13.28 0 01-.099-.097l-.029-.028-.041-.042-.069-.07-.05-.051-.05-.053a6.457 6.457 0 01-.168-.179l-.08-.088-.062-.07-.071-.08-.042-.049-.053-.062-.058-.068-.046-.056a7.175 7.175 0 01-.027-.033l-.045-.055-.066-.082-.041-.052-.05-.064-.02-.025a11.99 11.99 0 01-1.44-2.402zm-1.02-5.794l11.353 3.037a20.468 20.468 0 00-.469 2.011l10.817 2.894a12.076 12.076 0 01-1.845 2.005L.657 15.923l-.016-.046-.035-.104a11.965 11.965 0 01-.05-.153l-.007-.023a11.896 11.896 0 01-.207-.741l-.03-.126-.018-.08-.021-.097-.018-.081-.018-.09-.017-.084-.018-.094c-.026-.141-.05-.283-.071-.426l-.017-.118-.011-.083-.013-.102a12.01 12.01 0 01-.019-.161l-.005-.047a12.12 12.12 0 01-.034-2.145zm1.593-5.15l11.948 3.196c-.368.605-.705 1.231-1.01 1.875l11.295 3.022c-.142.82-.368 1.612-.668 2.365l-11.55-3.09L.124 10.26l.015-.1.008-.049.01-.067.015-.087.018-.098c.026-.148.056-.295.088-.442l.028-.124.02-.085.024-.097c.022-.09.045-.18.07-.268l.028-.102.023-.083.03-.1.025-.082.03-.096.026-.082.031-.095a11.896 11.896 0 011.01-2.232zm4.442-4.4L17.352 4.59a20.77 20.77 0 00-1.688 1.721l7.823 2.093c.267.852.442 1.744.513 2.665L2.106 5.213l.045-.065.027-.04.04-.055.046-.065.055-.076.054-.072.064-.086.05-.065.057-.073.055-.07.06-.074.055-.069.065-.077.054-.066.066-.077.053-.06.072-.082.053-.06.067-.074.054-.058.073-.078.058-.06.063-.067.168-.17.1-.098.059-.056.076-.071a12.084 12.084 0 012.272-1.677zM12.017 0h.097l.082.001.069.001.054.002.068.002.046.001.076.003.047.002.06.003.054.002.087.005.105.007.144.011.088.007.044.004.077.008.082.008.047.005.102.012.05.006.108.014.081.01.042.006.065.01.207.032.07.012.065.011.14.026.092.018.11.022.046.01.075.016.041.01L14.7.3l.042.01.065.015.049.012.071.017.096.024.112.03.113.03.113.032.05.015.07.02.078.024.073.023.05.016.05.016.076.025.099.033.102.036.048.017.064.023.093.034.11.041.116.045.1.04.047.02.06.024.041.018.063.026.04.018.057.025.11.048.1.046.074.035.075.036.06.028.092.046.091.045.102.052.053.028.049.026.046.024.06.033.041.022.052.029.088.05.106.06.087.051.057.034.053.032.096.059.088.055.098.062.036.024.064.041.084.056.04.027.062.042.062.043.023.017c.054.037.108.075.161.114l.083.06.065.048.056.043.086.065.082.064.04.03.05.041.086.069.079.065.085.071c.712.6 1.353 1.283 1.909 2.031L7.222.994l.062-.027.065-.028.081-.034.086-.035c.113-.045.227-.09.341-.131l.096-.035.093-.033.084-.03.096-.031c.087-.03.176-.058.264-.085l.091-.027.086-.025.102-.03.085-.023.1-.026L9.04.37l.09-.023.091-.022.095-.022.09-.02.098-.021.091-.02.095-.018.092-.018.1-.018.091-.016.098-.017.092-.014.097-.015.092-.013.102-.013.091-.012.105-.012.09-.01.105-.01c.093-.01.186-.018.28-.024l.106-.008.09-.005.11-.006.093-.004.1-.004.097-.002.099-.002.197-.002z\"></path>"},"nvidia-color":{"vb":"0 0 24 24","b":"<path d=\"M10.212 8.976V7.62c.127-.01.256-.017.388-.021 3.596-.117 5.957 3.184 5.957 3.184s-2.548 3.647-5.282 3.647a3.227 3.227 0 01-1.063-.175v-4.109c1.4.174 1.681.812 2.523 2.258l1.873-1.627a4.905 4.905 0 00-3.67-1.846 6.594 6.594 0 00-.729.044m0-4.476v2.025c.13-.01.259-.019.388-.024 5.002-.174 8.261 4.226 8.261 4.226s-3.743 4.69-7.643 4.69c-.338 0-.675-.031-1.007-.092v1.25c.278.038.558.057.838.057 3.629 0 6.253-1.91 8.794-4.169.421.347 2.146 1.193 2.501 1.564-2.416 2.083-8.048 3.763-11.24 3.763-.308 0-.603-.02-.894-.048V19.5H24v-15H10.21zm0 9.756v1.068c-3.356-.616-4.287-4.21-4.287-4.21a7.173 7.173 0 014.287-2.138v1.172h-.005a3.182 3.182 0 00-2.502 1.178s.615 2.276 2.507 2.931m-5.961-3.3c1.436-1.935 3.604-3.148 5.961-3.336V6.523C5.81 6.887 2 10.723 2 10.723s2.158 6.427 8.21 7.015v-1.166C5.77 16 4.25 10.958 4.25 10.958h-.002z\" fill=\"#74B71B\" fill-rule=\"nonzero\"></path>"},"openai":{"vb":"0 0 24 24","b":"<path d=\"M9.205 8.658v-2.26c0-.19.072-.333.238-.428l4.543-2.616c.619-.357 1.356-.523 2.117-.523 2.854 0 4.662 2.212 4.662 4.566 0 .167 0 .357-.024.547l-4.71-2.759a.797.797 0 00-.856 0l-5.97 3.473zm10.609 8.8V12.06c0-.333-.143-.57-.429-.737l-5.97-3.473 1.95-1.118a.433.433 0 01.476 0l4.543 2.617c1.309.76 2.189 2.378 2.189 3.948 0 1.808-1.07 3.473-2.76 4.163zM7.802 12.703l-1.95-1.142c-.167-.095-.239-.238-.239-.428V5.899c0-2.545 1.95-4.472 4.591-4.472 1 0 1.927.333 2.712.928L8.23 5.067c-.285.166-.428.404-.428.737v6.898zM12 15.128l-2.795-1.57v-3.33L12 8.658l2.795 1.57v3.33L12 15.128zm1.796 7.23c-1 0-1.927-.332-2.712-.927l4.686-2.712c.285-.166.428-.404.428-.737v-6.898l1.974 1.142c.167.095.238.238.238.428v5.233c0 2.545-1.974 4.472-4.614 4.472zm-5.637-5.303l-4.544-2.617c-1.308-.761-2.188-2.378-2.188-3.948A4.482 4.482 0 014.21 6.327v5.423c0 .333.143.571.428.738l5.947 3.449-1.95 1.118a.432.432 0 01-.476 0zm-.262 3.9c-2.688 0-4.662-2.021-4.662-4.519 0-.19.024-.38.047-.57l4.686 2.71c.286.167.571.167.856 0l5.97-3.448v2.26c0 .19-.07.333-.237.428l-4.543 2.616c-.619.357-1.356.523-2.117.523zm5.899 2.83a5.947 5.947 0 005.827-4.756C22.287 18.339 24 15.84 24 13.296c0-1.665-.713-3.282-1.998-4.448.119-.5.19-.999.19-1.498 0-3.401-2.759-5.947-5.946-5.947-.642 0-1.26.095-1.88.31A5.962 5.962 0 0010.205 0a5.947 5.947 0 00-5.827 4.757C1.713 5.447 0 7.945 0 10.49c0 1.666.713 3.283 1.998 4.448-.119.5-.19 1-.19 1.499 0 3.401 2.759 5.946 5.946 5.946.642 0 1.26-.095 1.88-.309a5.96 5.96 0 004.162 1.713z\"></path>"},"opencode":{"vb":"0 0 24 24","b":"<path d=\"M16 6H8v12h8V6zm4 16H4V2h16v20z\"></path>"},"openrouter-color":{"vb":"0 0 24 24","b":"<path d=\"M18.654 3.87a5.087 5.087 0 110 10.174L23.7 19.09c.64.641.187 1.737-.72 1.737H8.48a8.479 8.479 0 010-16.958h10.175zM8.479 7.26a5.087 5.087 0 100 10.176 5.087 5.087 0 000-10.175z\" fill=\"#C8FF00\"></path>"},"qwen-color":{"vb":"0 0 24 24","b":"<path d=\"M19.713 2.825h-5.907c0-.251-.066-.503-.196-.728L12.819.728A1.46 1.46 0 0 0 11.559 0h-1.58c-.52 0-1 .275-1.26.728l-2.42 4.19a1.45 1.45 0 0 0 0 1.453l.791 1.37c.26.448.74.727 1.26.727h11.36c.52 0 1-.275 1.26-.728l.79-1.37a1.45 1.45 0 0 0 0-1.451l-.79-1.37a1.46 1.46 0 0 0-1.26-.728zM.195 9.905l2.951 5.115a1.46 1.46 0 0 0-.531.531l-.791 1.37a1.45 1.45 0 0 0 0 1.452l.79 1.37c.26.448.74.727 1.26.727h4.84c.52 0 1-.275 1.26-.728l.79-1.37a1.45 1.45 0 0 0 0-1.451L5.086 7.083a1.46 1.46 0 0 0-1.26-.728h-1.58c-.52 0-1 .276-1.26.728l-.79 1.37a1.45 1.45 0 0 0 0 1.452m15.888 13.367 2.951-5.115c.217.125.469.196.728.196h1.582c.52 0 1-.275 1.26-.728l.79-1.37a1.45 1.45 0 0 0 0-1.451l-2.42-4.191a1.46 1.46 0 0 0-1.259-.728h-1.582c-.52 0-1 .276-1.259.728l-5.678 9.838a1.45 1.45 0 0 0 0 1.452l.79 1.37c.26.448.74.727 1.26.727h1.582c.52 0 1-.275 1.26-.728z\" fill=\"#082dff\"></path>"},"together-color":{"vb":"0 0 24 24","b":"<path d=\"M23.197 4.503A6 6 0 0015 2.307a5.973 5.973 0 00-2.995 4.933l5.996.008v.515h-5.996c.039.937.298 1.87.8 2.74a6 6 0 1010.39-6z\" fill=\"#EF2CC1\"></path><path d=\"M.805 4.5A6 6 0 003 12.697a5.972 5.972 0 005.77.127L5.779 7.627l.446-.257 2.997 5.192A6 6 0 10.804 4.5z\" fill=\"#CAAEF5\"></path><path d=\"M12 23.894a6 6 0 005.999-6c0-2.13-1.1-3.996-2.775-5.06l-3.005 5.189-.444-.258 2.997-5.192A6 6 0 1012 23.894z\" fill=\"#FC4C02\"></path>"},"vercel":{"vb":"0 0 24 24","b":"<path d=\"M12 0l12 20.785H0L12 0z\"></path>"},"vertexai-color":{"vb":"0 0 24 24","b":"<path d=\"M11.995 20.216a1.892 1.892 0 100 3.785 1.892 1.892 0 000-3.785zm0 2.806a.927.927 0 11.927-.914.914.914 0 01-.927.914z\" fill=\"#4285F4\"></path><path clip-rule=\"evenodd\" d=\"M21.687 14.144c.237.038.452.16.605.344a.978.978 0 01-.18 1.3l-8.24 6.082a1.892 1.892 0 00-1.147-1.508l8.28-6.08a.991.991 0 01.682-.138z\" fill=\"#669DF6\" fill-rule=\"evenodd\"></path><path clip-rule=\"evenodd\" d=\"M10.122 21.842l-8.217-6.066a.952.952 0 01-.206-1.287.978.978 0 011.287-.206l8.28 6.08a1.893 1.893 0 00-1.144 1.479z\" fill=\"#AECBFA\" fill-rule=\"evenodd\"></path><path d=\"M4.273 4.475a.978.978 0 01-.965-.965V1.09a.978.978 0 111.943 0v2.42a.978.978 0 01-.978.965zM4.247 13.034a.978.978 0 100-1.956.978.978 0 000 1.956zM4.247 10.19a.978.978 0 100-1.956.978.978 0 000 1.956zM4.247 7.332a.978.978 0 100-1.956.978.978 0 000 1.956z\" fill=\"#AECBFA\"></path><path d=\"M19.718 7.307a.978.978 0 01-.965-.979v-2.42a.965.965 0 011.93 0v2.42a.964.964 0 01-.965.979zM19.743 13.047a.978.978 0 100-1.956.978.978 0 000 1.956zM19.743 10.151a.978.978 0 100-1.956.978.978 0 000 1.956zM19.743 2.068a.978.978 0 100-1.956.978.978 0 000 1.956z\" fill=\"#4285F4\"></path><path d=\"M11.995 15.917a.978.978 0 01-.965-.965v-2.459a.978.978 0 011.943 0v2.433a.976.976 0 01-.978.991zM11.995 18.762a.978.978 0 100-1.956.978.978 0 000 1.956zM11.995 10.64a.978.978 0 100-1.956.978.978 0 000 1.956zM11.995 7.783a.978.978 0 100-1.956.978.978 0 000 1.956z\" fill=\"#669DF6\"></path><path d=\"M15.856 10.177a.978.978 0 01-.965-.965v-2.42a.977.977 0 011.702-.763.979.979 0 01.241.763v2.42a.978.978 0 01-.978.965zM15.869 4.913a.978.978 0 100-1.956.978.978 0 000 1.956zM15.869 15.853a.978.978 0 100-1.956.978.978 0 000 1.956zM15.869 12.996a.978.978 0 100-1.956.978.978 0 000 1.956z\" fill=\"#4285F4\"></path><path d=\"M8.121 15.853a.978.978 0 100-1.956.978.978 0 000 1.956zM8.121 7.783a.978.978 0 100-1.956.978.978 0 000 1.956zM8.121 4.913a.978.978 0 100-1.957.978.978 0 000 1.957zM8.134 12.996a.978.978 0 01-.978-.94V9.611a.965.965 0 011.93 0v2.445a.966.966 0 01-.952.94z\" fill=\"#AECBFA\"></path>"},"xiaomi":{"vb":"0 0 24 24","b":"<path d=\"M12 0C8.016 0 4.756.255 2.493 2.516.23 4.776 0 8.033 0 12.012c0 3.98.23 7.235 2.494 9.497C4.757 23.77 8.017 24 12 24c3.983 0 7.243-.23 9.506-2.491C23.77 19.247 24 15.99 24 12.012c0-3.984-.233-7.243-2.502-9.504C19.234.252 15.978 0 12 0zM4.906 7.405h5.624c1.47 0 3.007.068 3.764.827.746.746.827 2.233.83 3.676v4.54a.15.15 0 0 1-.152.147h-1.947a.15.15 0 0 1-.152-.148V11.83c-.002-.806-.048-1.634-.464-2.051-.358-.36-1.026-.441-1.72-.458H7.158a.15.15 0 0 0-.151.147v6.98a.15.15 0 0 1-.152.148H4.906a.15.15 0 0 1-.15-.148V7.554a.15.15 0 0 1 .15-.149zm12.131 0h1.949a.15.15 0 0 1 .15.15v8.892a.15.15 0 0 1-.15.148h-1.949a.15.15 0 0 1-.151-.148V7.554a.15.15 0 0 1 .151-.149zM8.92 10.948h2.046c.083 0 .15.066.15.147v5.352a.15.15 0 0 1-.15.148H8.92a.15.15 0 0 1-.152-.148v-5.352a.15.15 0 0 1 .152-.147Z\"/>"},"zhipu-color":{"vb":"0 0 24 24","b":"<path d=\"M11.991 23.503a.24.24 0 00-.244.248.24.24 0 00.244.249.24.24 0 00.245-.249.24.24 0 00-.22-.247l-.025-.001zM9.671 5.365a1.697 1.697 0 011.099 2.132l-.071.172-.016.04-.018.054c-.07.16-.104.32-.104.498-.035.71.47 1.279 1.186 1.314h.366c1.309.053 2.338 1.173 2.286 2.523-.052 1.332-1.152 2.38-2.478 2.327h-.174c-.715.018-1.274.64-1.239 1.368 0 .124.018.23.053.337.209.373.54.658.96.8.75.23 1.517-.125 1.9-.782l.018-.035c.402-.64 1.17-.96 1.92-.711.854.284 1.378 1.226 1.099 2.167a1.661 1.661 0 01-2.077 1.102 1.711 1.711 0 01-.907-.711l-.017-.035c-.2-.323-.463-.58-.851-.711l-.056-.018a1.646 1.646 0 00-1.954.746 1.66 1.66 0 01-1.065.764 1.677 1.677 0 01-1.989-1.279c-.209-.906.332-1.83 1.257-2.043a1.51 1.51 0 01.296-.035h.018c.68-.071 1.151-.622 1.116-1.333a1.307 1.307 0 00-.227-.693 2.515 2.515 0 01-.366-1.403 2.39 2.39 0 01.366-1.208c.14-.195.21-.444.227-.693.018-.71-.506-1.261-1.186-1.332l-.07-.018a1.43 1.43 0 01-.299-.07l-.05-.019a1.7 1.7 0 01-1.047-2.114 1.68 1.68 0 012.094-1.101zm-5.575 10.11c.26-.264.639-.367.994-.27.355.096.633.379.728.74.095.362-.007.748-.267 1.013-.402.41-1.053.41-1.455 0a1.062 1.062 0 010-1.482zm14.845-.294c.359-.09.738.024.992.297.254.274.344.665.237 1.025-.107.36-.396.634-.756.718-.551.128-1.1-.22-1.23-.781a1.05 1.05 0 01.757-1.26zm-.064-4.39c.314.32.49.753.49 1.206 0 .452-.176.886-.49 1.206-.315.32-.74.5-1.185.5-.444 0-.87-.18-1.184-.5a1.727 1.727 0 010-2.412 1.654 1.654 0 012.369 0zm-11.243.163c.364.484.447 1.128.218 1.691a1.665 1.665 0 01-2.188.923c-.855-.36-1.26-1.358-.907-2.228a1.68 1.68 0 011.33-1.038c.593-.08 1.183.169 1.547.652zm11.545-4.221c.368 0 .708.2.892.524.184.324.184.724 0 1.048a1.026 1.026 0 01-.892.524c-.568 0-1.03-.47-1.03-1.048 0-.579.462-1.048 1.03-1.048zm-14.358 0c.368 0 .707.2.891.524.184.324.184.724 0 1.048a1.026 1.026 0 01-.891.524c-.569 0-1.03-.47-1.03-1.048 0-.579.461-1.048 1.03-1.048zm10.031-1.475c.925 0 1.675.764 1.675 1.706s-.75 1.705-1.675 1.705-1.674-.763-1.674-1.705c0-.942.75-1.706 1.674-1.706zm-2.626-.684c.362-.082.653-.356.761-.718a1.062 1.062 0 00-.238-1.028 1.017 1.017 0 00-.996-.294c-.547.14-.881.7-.752 1.257.13.558.675.907 1.225.783zm0 16.876c.359-.087.644-.36.75-.72a1.062 1.062 0 00-.237-1.019 1.018 1.018 0 00-.985-.301 1.037 1.037 0 00-.762.717c-.108.361-.017.754.239 1.028.245.263.606.377.953.305l.043-.01zM17.19 3.5a.631.631 0 00.628-.64c0-.355-.279-.64-.628-.64a.631.631 0 00-.628.64c0 .355.28.64.628.64zm-10.38 0a.631.631 0 00.628-.64c0-.355-.28-.64-.628-.64a.631.631 0 00-.628.64c0 .355.279.64.628.64zm-5.182 7.852a.631.631 0 00-.628.64c0 .354.28.639.628.639a.63.63 0 00.627-.606l.001-.034a.62.62 0 00-.628-.64zm5.182 9.13a.631.631 0 00-.628.64c0 .355.279.64.628.64a.631.631 0 00.628-.64c0-.355-.28-.64-.628-.64zm10.38.018a.631.631 0 00-.628.64c0 .355.28.64.628.64a.631.631 0 00.628-.64c0-.355-.279-.64-.628-.64zm5.182-9.148a.631.631 0 00-.628.64c0 .354.279.639.628.639a.631.631 0 00.628-.64c0-.355-.28-.64-.628-.64zm-.384-4.992a.24.24 0 00.244-.249.24.24 0 00-.244-.249.24.24 0 00-.244.249c0 .142.122.249.244.249zM11.991.497a.24.24 0 00.245-.248A.24.24 0 0011.99 0a.24.24 0 00-.244.249c0 .133.108.236.223.247l.021.001zM2.011 6.36a.24.24 0 00.245-.249.24.24 0 00-.244-.249.24.24 0 00-.244.249.24.24 0 00.244.249zm0 11.263a.24.24 0 00-.243.248.24.24 0 00.244.249.24.24 0 00.244-.249.252.252 0 00-.244-.248zm19.995-.018a.24.24 0 00-.245.248.24.24 0 00.245.25.24.24 0 00.244-.25.252.252 0 00-.244-.248z\" fill=\"#3859FF\" fill-rule=\"nonzero\"></path>"}};
var PROVIDER_LOGO_TINT = {"ling":"#1677FF","baseten":"#0E1116","cerebras-color":"#F15A29","cloudflare":"#F38020","githubcopilot":"#24292F","groq":"#F55036","kimi-color":"#111827","moonshot":"#111827","openai":"#000000","opencode":"#0F172A","vercel":"#000000","grok":"#000000","xiaomi":"#FF6900"};
var PROVIDER_LOGO_BY_ID = {"amazon-bedrock":"bedrock-color","ant-ling":"ling","anthropic":"claude-color","azure":"azure-color","baseten":"baseten","cerebras":"cerebras-color","cloudflare-ai-gateway":"cloudflare","cloudflare-workers-ai":"cloudflare","deepseek":"deepseek-color","fireworks":"fireworks-color","github-copilot":"githubcopilot","google":"gemini-color","google-vertex":"vertexai-color","groq":"groq","huggingface":"huggingface-color","kimi-coding":"kimi-color","meta":"meta-color","minimax":"minimax-color","minimax-cn":"minimax-color","mistral":"mistral-color","moonshotai":"moonshot","moonshotai-cn":"moonshot","nvidia":"nvidia-color","openai":"openai","openai-codex":"openai","opencode":"opencode","opencode-go":"opencode","openrouter":"openrouter-color","qwen-token-plan":"qwen-color","qwen-token-plan-cn":"qwen-color","qwen-token-plan-individual":"qwen-color","qwen-token-plan-individual-cn":"qwen-color","together":"together-color","vercel-ai-gateway":"vercel","xai":"grok","xiaomi":"xiaomi","xiaomi-token-plan-ams":"xiaomi","xiaomi-token-plan-cn":"xiaomi","xiaomi-token-plan-sgp":"xiaomi","zai":"zhipu-color","zai-coding-cn":"zhipu-color"};
// Marks whose artwork is drawn for a dark plate (light gradient / white ink)
// get their own tile colour instead of the default white app-icon tile.
var PROVIDER_LOGO_FRAME = {"bedrock-color":{"bg":"#0D1117","fg":"#FFFFFF"}};
function providerLogoSvg(providerId) {
  var key = PROVIDER_LOGO_BY_ID[providerId];
  var logo = key ? PROVIDER_LOGO[key] : null;
  if (!logo) return null;
  return '<svg viewBox="' + logo.vb + '" fill="currentColor" aria-hidden="true" focusable="false">' + logo.b + '</svg>';
}
function paintProviderIcon(icon, providerId, meta) {
  if (!icon) return;
  var key = PROVIDER_LOGO_BY_ID[providerId];
  var svg = providerLogoSvg(providerId);
  icon.className = "dsh-pp-ico";
  icon.style.background = "";
  icon.style.color = "";
  if (!svg) {
    icon.setAttribute("data-glyph", "1");
    icon.textContent = (meta && meta.glyph) || "?";
    icon.style.background = (meta && meta.color) || "#7A7F8C";
    icon.style.color = (meta && meta.fg) || "#FFFFFF";
    return;
  }
  icon.removeAttribute("data-glyph");
  var frame = (key && PROVIDER_LOGO_FRAME[key]) || null;
  if (frame && frame.bg) icon.style.background = frame.bg;
  icon.style.color = (frame && frame.fg) || (key && PROVIDER_LOGO_TINT[key]) || (meta && meta.color) || "#2B2D38";
  icon.innerHTML = svg;
}

function pickerChevronSvg() {
  return '<svg viewBox="0 0 16 16" width="14" height="14" fill="none" aria-hidden="true"><path d="M4 6.2 8 10.2 12 6.2" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
}
function pickerSearchSvg() {
  return '<svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><circle cx="7" cy="7" r="4.2" stroke="currentColor" stroke-width="1.5"/><path d="M10.4 10.4 13.4 13.4" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>';
}
function pickerCheckSvg() {
  return '<svg viewBox="0 0 16 16" width="14" height="14" fill="none" aria-hidden="true"><path d="M3.6 8.4 6.4 11.2 12.4 5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';
}

function mountProviderPicker() {
  if (typeof document === "undefined" || !document.body) return;
  if (globalThis.__dshProviderPickerInstalled) return;
  globalThis.__dshProviderPickerInstalled = true;

  var SELECT_SCOPE = '[role="dialog"] select[aria-label="提供商"]';
  var pop = null;
  var popField = null;
  var popSel = null;
  var popBtn = null;
  var filtered = [];
  var activeIndex = -1;
  var popList = null;

  function closePop() {
    if (pop && pop.parentNode) pop.parentNode.removeChild(pop);
    pop = null; popField = null; popSel = null; popList = null;
    activeIndex = -1; filtered = [];
    if (popBtn) popBtn.setAttribute("data-open", "0");
    popBtn = null;
  }

  function positionPop() {
    if (!pop || !popBtn) return;
    var rect = popBtn.getBoundingClientRect();
    var vw = window.innerWidth;
    var vh = window.innerHeight;
    // Keep the popover inside the settings dialog itself (not just the viewport):
    // the card is overflow:clip and users read an overflow as "the dropdown
    // escaped the panel".
    var box = { left: 8, top: 8, right: vw - 8, bottom: vh - 8 };
    var dlgEl = document.querySelector('[role="dialog"]');
    if (dlgEl) {
      var dr = dlgEl.getBoundingClientRect();
      if (dr.width > 160 && dr.height > 160) {
        box = { left: dr.left + 8, top: dr.top + 8, right: dr.right - 8, bottom: dr.bottom - 8 };
      }
    }
    var width = Math.min(Math.max(rect.width, 330), 430, box.right - box.left);
    var left = Math.min(Math.max(box.left, rect.left), box.right - width);
    var below = box.bottom - rect.bottom;
    var above = rect.top - box.top;
    var openUp = below < 240 && above > below;
    var space = openUp ? above : below;
    var maxHeight = Math.min(392, Math.max(120, space - 6));
    var top = openUp ? Math.max(box.top, rect.top - maxHeight - 6) : Math.min(box.bottom - maxHeight, rect.bottom + 6);
    pop.style.width = width + "px";
    pop.style.left = Math.round(left) + "px";
    pop.style.maxHeight = Math.round(maxHeight) + "px";
    pop.style.top = Math.round(top) + "px";
    pop.style.setProperty("--dsh-pp-max", maxHeight + "px");
  }

  function syncBtn(field, sel, btn) {
    if (!btn) return;
    var meta = providerMetaOf(sel.value);
    var icon = btn.querySelector(".dsh-pp-ico");
    var label = btn.querySelector(".dsh-pp-name");
    paintProviderIcon(icon, sel.value, meta);
    if (label) label.textContent = meta.name;
    btn.setAttribute("data-value", sel.value);
    btn.title = meta.name + " · " + sel.value;
  }

  function setActive(next) {
    if (!popList) return;
    var nodes = popList.querySelectorAll(".dsh-pp-item");
    if (nodes.length === 0) return;
    if (activeIndex >= 0 && nodes[activeIndex]) nodes[activeIndex].removeAttribute("data-active");
    activeIndex = (next + nodes.length) % nodes.length;
    var node = nodes[activeIndex];
    node.setAttribute("data-active", "1");
    try { node.scrollIntoView({ block: "nearest" }); } catch (_e) {}
  }

  function renderList(listEl, keyword) {
    var kw = String(keyword || "").trim().toLowerCase();
    listEl.textContent = "";
    filtered = [];
    activeIndex = -1;
    var buckets = {};
    for (var i = 0; i < popSel.options.length; i++) {
      var opt = popSel.options[i];
      var meta = providerMetaOf(opt.value);
      var hay = (meta.name + " " + opt.value + " " + (opt.textContent || "")).toLowerCase();
      if (kw && hay.indexOf(kw) < 0) continue;
      var group = meta.group || "global";
      if (!buckets[group]) buckets[group] = [];
      buckets[group].push({ id: opt.value, meta: meta });
    }
    for (var g = 0; g < PROVIDER_GROUP_ORDER.length; g++) {
      var key = PROVIDER_GROUP_ORDER[g];
      var list = buckets[key];
      if (!list || list.length === 0) continue;
      var head = document.createElement("div");
      head.className = "dsh-pp-group";
      head.textContent = PROVIDER_GROUP_NAME[key] || key;
      listEl.appendChild(head);
      for (var j = 0; j < list.length; j++) {
        var entry = list[j];
        var item = document.createElement("button");
        item.type = "button";
        item.className = "dsh-pp-item";
        item.setAttribute("role", "option");
        item.setAttribute("aria-selected", entry.id === popSel.value ? "true" : "false");
        item.setAttribute("data-value", entry.id);
        var icon = document.createElement("span");
        icon.className = "dsh-pp-ico";
        paintProviderIcon(icon, entry.id, entry.meta);
        var label = document.createElement("span");
        label.className = "dsh-pp-name";
        label.textContent = entry.meta.name;
        var check = document.createElement("span");
        check.className = "dsh-pp-check";
        check.innerHTML = pickerCheckSvg();
        item.appendChild(icon);
        item.appendChild(label);
        item.appendChild(check);
        item.addEventListener("click", function (event) {
          event.preventDefault();
          event.stopPropagation();
          pickOption(this.getAttribute("data-value"));
        });
        listEl.appendChild(item);
        filtered.push(entry);
      }
    }
    if (filtered.length === 0) {
      var empty = document.createElement("div");
      empty.className = "dsh-pp-empty";
      empty.textContent = "没有匹配的提供商";
      listEl.appendChild(empty);
    }
  }

  function pickOption(providerId) {
    if (!popField) return;
    var sel = popField.querySelector('select[aria-label="提供商"]');
    if (!sel) { closePop(); return; }
    sel.value = providerId;
    sel.dispatchEvent(new Event("change", { bubbles: true }));
    var btn = popField.querySelector(".dsh-pp-btn");
    if (btn) syncBtn(popField, sel, btn);
    closePop();
  }

  function buildPop(field, sel, btn) {
    closePop();
    popField = field; popSel = sel; popBtn = btn;
    pop = document.createElement("div");
    pop.className = "dsh-pp-pop";
    pop.setAttribute("data-dsh-pp-pop", "1");
    pop.setAttribute("role", "listbox");
    pop.setAttribute("aria-label", "选择提供商");

    var search = document.createElement("div");
    search.className = "dsh-pp-search";
    var searchIcon = document.createElement("span");
    searchIcon.className = "dsh-pp-search-icon";
    searchIcon.innerHTML = pickerSearchSvg();
    var input = document.createElement("input");
    input.type = "text";
    input.placeholder = "搜索提供商";
    input.setAttribute("aria-label", "搜索提供商");
    search.appendChild(searchIcon);
    search.appendChild(input);

    var listEl = document.createElement("div");
    listEl.className = "dsh-pp-list";
    popList = listEl;

    pop.appendChild(search);
    pop.appendChild(listEl);
    document.body.appendChild(pop);
    btn.setAttribute("data-open", "1");

    renderList(listEl, "");
    positionPop();

    input.addEventListener("input", function () { renderList(listEl, input.value); });
    setTimeout(function () { try { input.focus(); } catch (_e) {} }, 0);
  }

  function enhance(sel) {
    var field = sel.parentElement;
    if (!field) return;
    field.classList.add("dsh-pp-field");
    var btn = field.querySelector(".dsh-pp-btn");
    if (!btn) {
      btn = document.createElement("button");
      btn.type = "button";
      btn.className = "dsh-pp-btn";
      btn.setAttribute("data-dsh-pp-btn", "1");
      var icon = document.createElement("span");
      icon.className = "dsh-pp-ico";
      var label = document.createElement("span");
      label.className = "dsh-pp-name";
      var chev = document.createElement("span");
      chev.className = "dsh-pp-chev";
      chev.innerHTML = pickerChevronSvg();
      btn.appendChild(icon);
      btn.appendChild(label);
      btn.appendChild(chev);
      field.insertBefore(btn, sel);
      btn.addEventListener("click", function (event) {
        event.preventDefault();
        event.stopPropagation();
        if (pop) { closePop(); return; }
        buildPop(field, sel, btn);
      });
    }
    sel.setAttribute("data-dsh-pp", "1");
    sel.setAttribute("tabindex", "-1");
    sel.setAttribute("aria-hidden", "true");
    sel.style.position = "absolute";
    sel.style.opacity = "0";
    sel.style.pointerEvents = "none";
    sel.style.width = "1px";
    sel.style.height = "1px";
    sel.style.minWidth = "0";
    sel.style.padding = "0";
    sel.style.border = "0";
    sel.style.margin = "0";
    syncBtn(field, sel, btn);
  }

  function scan() {
    try {
      var list = document.querySelectorAll(SELECT_SCOPE);
      for (var i = 0; i < list.length; i++) {
        if (list[i].getAttribute("data-dsh-pp") !== "1") enhance(list[i]);
        else {
          var field = list[i].parentElement;
          var btn = field && field.querySelector(".dsh-pp-btn");
          if (btn) syncBtn(field, list[i], btn);
        }
      }
      if (pop && popSel && !document.documentElement.contains(popSel)) closePop();
    } catch (e) {
      harnessLog("provider-picker-scan", e);
    }
  }

  var scheduled = false;
  function schedule() {
    if (scheduled) return;
    scheduled = true;
    setTimeout(function () { scheduled = false; scan(); }, 90);
  }

  try {
    var observer = new MutationObserver(schedule);
    glueRuntimeRegister('observers', observer);
    observer.observe(document.body, { childList: true, subtree: true });
  } catch (e) {
    harnessLog("provider-picker-observer", e);
  }

  document.addEventListener("mousedown", function (event) {
    if (!pop) return;
    if (pop.contains(event.target)) return;
    if (popBtn && popBtn.contains(event.target)) return;
    closePop();
  }, true);
  document.addEventListener("keydown", function (event) {
    if (!pop) return;
    // Keys belong to the popover while it is open: handle them at the capture
    // phase so behaviour does not depend on where focus sits (the trigger
    // button, the search box, or the list).
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      var back = popBtn;
      closePop();
      if (back) { try { back.focus(); } catch (_e) {} }
      return;
    }
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      event.stopPropagation();
      setActive(event.key === "ArrowDown" ? activeIndex + 1 : activeIndex - 1);
      return;
    }
    if (event.key === "Enter") {
      event.preventDefault();
      event.stopPropagation();
      var current = filtered[activeIndex];
      if (current) pickOption(current.id);
    }
  }, true);
  window.addEventListener("resize", positionPop);
  document.addEventListener("scroll", positionPop, true);

  scan();
}

