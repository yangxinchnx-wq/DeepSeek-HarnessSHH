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

// 插件默认在 plugin.json 里停用（enabled:false）；启用后即挂载，也可用
// localStorage dsh_harness_flags.brand=false 临时关闭。
registerHarnessFeature({
  id: "brand-policy",
  flag: "brand",
  defaultEnabled: true,
  mount: function () { mountBrandPolicy(); },
});
