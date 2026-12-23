// 主题插件（客户端片段）：Luminex 主题 CSS / 运行时、stock 主题桥接。
var LUMINEX_CSS = __LUMINEX_CSS__;
var luminexRuntime = {
  /*__BLOCK_THEME_RUNTIME__*/
};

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
      else if (choice && choice.id && /^(preset-[234]|light|dark|system)$/.test(choice.id)) saved = choice.id;
      else if (choice) {
        saved = "";
        try { window.localStorage.removeItem("dsh_appearance_preset"); } catch (_e) {}
      }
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

__harnessThemeCssProvider = function () { return LUMINEX_CSS; };
registerHarnessFeature({
  id: "theme",
  flag: "theme",
  defaultEnabled: true,
  mount: function (ctx) {
    try {
      ctx.inject(["theme"], function (host) {
        svc.theme = host.theme;
        syncThemeAttrs(null);
      });
    } catch (e) { harnessLog("theme-inject", e); }
    try {
      ctx.on("theme/change", function (snapshot) {
        syncThemeAttrs(snapshot);
      });
    } catch (e) { harnessLog("theme-change-subscribe", e); }
    mountLuminexTheme();
  },
});
