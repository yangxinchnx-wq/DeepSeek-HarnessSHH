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
  // The native window caption is transparent now (electron/lib/theme-overlay.mjs), so the legacy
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
          // 2026-12-18（用户反馈「对话丢失」）：关闭标签不再服务端归档会话。
          // closedIds 是内存态，重启后自动恢复；归档只能由用户在行菜单里显式触发。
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
// 本地插件功能注册表（plugins/<id>/client.js 片段在下方拼接后注册功能）。
// 停用 / 删除插件后对应片段不再拼入，功能自然消失；FLAGS 仍可运行时覆盖。
// ---------------------------------------------------------------------------
var __harnessFeatures = [];
var __harnessCssParts = [];
var __harnessThemeCssProvider = null;
function registerHarnessFeature(feature) {
  if (!feature || !feature.id || typeof feature.mount !== "function") return;
  __harnessFeatures.push(feature);
}
function registerHarnessCss(id, css) {
  if (css) __harnessCssParts.push(String(css));
}
function harnessFeatureEnabled(feature) {
  var has = !!feature.flag && Object.prototype.hasOwnProperty.call(FLAGS, feature.flag);
  if (feature.defaultEnabled === false) {
    return has ? FLAGS[feature.flag] === true : false;
  }
  return has ? FLAGS[feature.flag] !== false : true;
}
function installHarnessStyles() {
  if (typeof document === "undefined" || !document.body) return;
  var styleId = "dsh-harness-luminex-css";
  var style = document.getElementById(styleId);
  if (!style) {
    style = document.createElement("style");
    style.id = styleId;
    document.head.appendChild(style);
  }
  var themeCss = "";
  if (__harnessThemeCssProvider) {
    try { themeCss = __harnessThemeCssProvider() || ""; } catch (_e) {}
  }
  style.textContent = [themeCss, __harnessCssParts.join(String.fromCharCode(10)), CSS_EXTRA].filter(Boolean).join(String.fromCharCode(10));
}
// 标签栏插件停用时的兜底 store：内核 __dshCreateNewTab 依赖该函数。
if (typeof getDshBrowserTabsStore !== "function") {
  var getDshBrowserTabsStore = function () {
    if (!globalThis.__dshBrowserTabsStore) {
      globalThis.__dshBrowserTabsStore = { order: [], closedIds: new Set(), optimisticTabs: new Map(), customTitles: new Map(), activeSessionId: "", optimisticActiveId: void 0, seq: 0, emit: function () {}, setCustomTitle: function () {}, resolveOptimisticTab: function () {} };
    }
    return globalThis.__dshBrowserTabsStore;
  };
}

/*__LOCAL_PLUGIN_FRAGMENTS__*/

// ---------------------------------------------------------------------------
// apply(ctx) — 内核入口：初始化运行时、注入核心服务，然后逐个挂载已拼入的
// 本地插件功能（registerHarnessFeature）。
// ---------------------------------------------------------------------------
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
  installHarnessStyles();
  try {
    ctx.inject(
      ["sessions", "uiWorkspace", "uiConversation", "layout"],
      function (host) {
        svc.sessions = host.sessions;
        svc.uiWorkspace = host.uiWorkspace;
        svc.uiConversation = host.uiConversation;
        svc.layout = host.layout;
        captureServices(ctx);
      },
    );
  } catch (e) {
    harnessLog("service-inject", e);
  }
  for (var fi = 0; fi < __harnessFeatures.length; fi++) {
    var feature = __harnessFeatures[fi];
    if (!harnessFeatureEnabled(feature)) continue;
    try {
      feature.mount(ctx);
    } catch (e) {
      harnessLog("feature:" + feature.id, e);
    }
  }
  // 自愈兜底（防误杀版）：portal 家族里只有 tabs-bar 的正确位置是 body>tabs-anchor，
  // 其余插件 portal 的挂载位置各有各的契约，本巡检一概不管位置，只处理唯一的通用异常：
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
}
exports.apply = apply;
exports.inject = inject;
return module.exports;
}});
