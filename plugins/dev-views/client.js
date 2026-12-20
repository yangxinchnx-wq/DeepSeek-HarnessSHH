// 轨迹 / 开发者视图自愈：上游每次刷新都会把 developerTools 开关重置为关闭。
registerHarnessFeature({
  id: "dev-views",
  flag: "devViews",
  defaultEnabled: true,
  mount: function (ctx) {
    try {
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
  },
});
