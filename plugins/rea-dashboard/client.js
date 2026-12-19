// ---------------------------------------------------------------------------
// REA reverse-engineering dashboard: an official sidebar.panellist entry
// (order 29 — one notch above the 破甲控制台 at 30) paired with a main-slot
// page, exactly the mechanism dsh-purge uses. Data comes from the harness
// server's /api/rea-dashboard/* endpoints (rea-dashboard-api.ts).
// ---------------------------------------------------------------------------
var REA_PAGE_CSS = `
.dshrea-page{--dshrea-line:var(--dsw-alias-border-l1,rgba(127,127,127,.22));--dshrea-line-strong:var(--dsw-alias-border-l2,rgba(127,127,127,.4));--dshrea-fg:var(--dsw-alias-label-primary,currentColor);--dshrea-mute:var(--dsw-alias-label-secondary,color-mix(in srgb,currentColor 62%,transparent));--dshrea-bg:var(--dsw-alias-bg-layer-1,transparent);--dshrea-bg-2:var(--dsw-alias-bg-layer-2,rgba(127,127,127,.06));--dshrea-solid:var(--dsw-alias-label-primary,#1a1a1a);--dshrea-accent:var(--dsw-alias-brand-primary,#4d6bfe);--dshrea-ok:var(--dsw-alias-state-success-primary,#1f9d55);--dshrea-warn:var(--dsw-alias-state-warn-primary,#b7791f);--dshrea-bad:var(--dsw-alias-state-error-primary,#d14343);box-sizing:border-box;height:100%;min-height:0;overflow:auto;padding:20px 24px 40px;color:var(--dshrea-fg);font:inherit;line-height:1.55;-webkit-font-smoothing:antialiased}
.dshrea-page *{box-sizing:border-box}
.dshrea-page h1{margin:0;font-size:1.15em;font-weight:600}
.dshrea-sub{margin:2px 0 0;font-size:.86em;color:var(--dshrea-mute);line-height:1.6}
.dshrea-head{display:flex;align-items:center;gap:12px;min-width:0}
.dshrea-glyph{display:inline-flex;align-items:center;justify-content:center;width:34px;height:34px;border-radius:10px;border:1px solid var(--dshrea-line);background:var(--dshrea-bg-2);color:var(--dshrea-accent);flex:none}
.dshrea-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:12px;margin-top:14px}
.dshrea-card{border:1px solid var(--dshrea-line);border-radius:12px;background:var(--dshrea-bg);padding:16px 18px;margin:0;min-width:0}
.dshrea-card h3{margin:0 0 10px;font-size:.95em;font-weight:600;display:flex;align-items:center;gap:8px}
.dshrea-row{display:flex;align-items:center;gap:8px;font-size:.86em;margin:4px 0;min-width:0}
.dshrea-mono{font-family:var(--dsw-alias-font-mono,ui-monospace,monospace);font-size:.8em;word-break:break-all;color:var(--dshrea-mute)}
.dshrea-dot{width:7px;height:7px;border-radius:50%;background:var(--dshrea-mute);flex:none}
.dshrea-dot.ok{background:var(--dshrea-ok)}
.dshrea-dot.warn{background:var(--dshrea-warn)}
.dshrea-dot.bad{background:var(--dshrea-bad)}
.dshrea-wide{grid-column:1/-1}
.dshrea-tag{display:inline-flex;align-items:center;font-size:.74em;padding:1px 8px;border-radius:999px;border:1px solid var(--dshrea-line);color:var(--dshrea-mute);white-space:nowrap}
.dshrea-count{font-size:.78em;color:var(--dshrea-mute);white-space:nowrap}
.dshrea-pill{display:inline-flex;align-items:center;gap:6px;font-size:.76em;padding:2px 9px;border-radius:999px;border:1px solid var(--dshrea-line);background:var(--dshrea-bg-2)}
.dshrea-actions{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-top:10px}
.dshrea-btn{font:inherit;font-size:.84em;padding:5px 14px;border-radius:8px;border:1px solid var(--dshrea-line-strong);background:var(--dshrea-bg-2);color:var(--dshrea-fg);cursor:pointer}
.dshrea-btn:hover:not(:disabled){border-color:var(--dshrea-accent);color:var(--dshrea-accent)}
.dshrea-btn:disabled{opacity:.5;cursor:not-allowed}
.dshrea-btn-primary{background:var(--dshrea-accent);border-color:var(--dshrea-accent);color:var(--dshrea-bg,#fff)}
.dshrea-btn-primary:hover:not(:disabled){color:#fff}
.dshrea-input{font:inherit;font-size:.86em;padding:5px 10px;border-radius:8px;border:1px solid var(--dshrea-line-strong);background:var(--dshrea-bg);color:var(--dshrea-fg);min-width:0}
.dshrea-input:focus{outline:none;border-color:var(--dshrea-accent)}
.dshrea-msg{font-size:.84em;color:var(--dshrea-mute);margin:8px 0 0;word-break:break-word}
.dshrea-note{font-size:.8em;color:var(--dshrea-mute);margin:10px 0 0;line-height:1.6}
.dshrea-list{display:flex;flex-direction:column;gap:2px;overflow:auto;min-height:0}
.dshrea-fam{border-top:1px solid var(--dshrea-line);padding:10px 0 4px;margin-top:8px}
.dshrea-fam:first-of-type{border-top:none;margin-top:0;padding-top:0}
.dshrea-fam-head{display:flex;align-items:center;gap:8px;flex-wrap:wrap;font-size:.88em}
.dshrea-fam-name{font-weight:600}
.dshrea-tool-row{display:flex;gap:10px;font-size:.8em;padding:2px 0;min-width:0}
.dshrea-tool-name{font-family:var(--dsw-alias-font-mono,ui-monospace,monospace);color:var(--dshrea-fg);flex:none;max-width:40%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.dshrea-tool-desc{color:var(--dshrea-mute);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0;flex:1}
.dshrea-checks{display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:6px;margin-top:8px}
.dshrea-check{display:flex;align-items:center;gap:8px;font-size:.84em;padding:5px 10px;border:1px solid var(--dshrea-line);border-radius:8px;cursor:pointer;min-width:0}
.dshrea-check.on{border-color:var(--dshrea-accent);background:var(--dshrea-bg-2)}
.dshrea-check input{accent-color:var(--dshrea-accent);margin:0}
.dshrea-history{display:flex;flex-direction:column;gap:4px;max-height:260px;overflow:auto}
.dshrea-hist-row{display:flex;align-items:center;gap:8px;font-size:.82em;min-width:0}
.dshrea-hist-path{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-family:var(--dsw-alias-font-mono,ui-monospace,monospace)}
`;

// REA's published tool-family contract, mirrored from
// node_modules/rea-agents/dist/contracts/toolFamilyIds.js (dashboard-side copy).
var REA_UI_FAMILIES = ["direct", "enhanced", "native", "artifact", "managed", "firmware", "uefi", "android", "pcap", "flutter", "frida", "apktool", "adb", "browser", "electron", "javascript-runtime", "application", "session"];
var REA_UI_DEFAULT = ["session", "enhanced", "electron", "javascript-runtime"];

function ReaDashPanelIcon(props) {
  var size = (props && props.size) || 18;
  return react.createElement(
    "svg",
    { width: size, height: size, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.6, "aria-hidden": true },
    react.createElement("path", { d: "M9 3h6M10 3v5.2L4.8 17a3 3 0 0 0 2.7 4.5h9a3 3 0 0 0 2.7-4.5L14 8.2V3" }),
    react.createElement("path", { d: "M7.5 13.5h9" })
  );
}

function ReaDashboardPage() {
  var h = react.createElement;
  var summaryState = react.useState(null);
  var summary = summaryState[0];
  var setSummary = summaryState[1];
  var probeState = react.useState(null);
  var probe = probeState[0];
  var setProbe = probeState[1];
  var doctorState = react.useState(null);
  var doctor = doctorState[0];
  var setDoctor = doctorState[1];
  var historyState = react.useState([]);
  var history = historyState[0];
  var setHistory = historyState[1];
  var targetState = react.useState("");
  var target = targetState[0];
  var setTarget = targetState[1];
  var runningState = react.useState(false);
  var running = runningState[0];
  var setRunning = runningState[1];
  var runMsgState = react.useState("");
  var runMsg = runMsgState[0];
  var setRunMsg = runMsgState[1];
  var pageErrState = react.useState("");
  var pageErr = pageErrState[0];
  var setPageErr = pageErrState[1];
  var filterState = react.useState("");
  var filter = filterState[0];
  var setFilter = filterState[1];
  var catalogState = react.useState(null);
  var catalog = catalogState[0];
  var setCatalog = catalogState[1];
  var catalogBusyState = react.useState(false);
  var catalogBusy = catalogBusyState[0];
  var setCatalogBusy = catalogBusyState[1];
  var catalogMsgState = react.useState("");
  var catalogMsg = catalogMsgState[0];
  var setCatalogMsg = catalogMsgState[1];
  var catFilterState = react.useState("");
  var catFilter = catFilterState[0];
  var setCatFilter = catFilterState[1];
  var mountSelState = react.useState(null);
  var mountSel = mountSelState[0];
  var setMountSel = mountSelState[1];
  var mountAllState = react.useState(REA_UI_FAMILIES);
  var mountAll = mountAllState[0];
  var setMountAll = mountAllState[1];
  var mountBusyState = react.useState(false);
  var mountBusy = mountBusyState[0];
  var setMountBusy = mountBusyState[1];
  var mountMsgState = react.useState("");
  var mountMsg = mountMsgState[0];
  var setMountMsg = mountMsgState[1];
  var restartingState = react.useState(false);
  var restarting = restartingState[0];
  var setRestarting = restartingState[1];

  react.useEffect(function () {
    (async function () {
      try {
        var results = await Promise.all([
          fetch("/api/rea-dashboard/summary", { cache: "no-store" }).then(function (r) { return r.json(); }),
          fetch("/api/rea-dashboard/history", { cache: "no-store" }).then(function (r) { return r.json(); }),
          fetch("/api/rea-dashboard/mount", { cache: "no-store" }).then(function (r) { return r.json(); }),
          fetch("/api/rea-dashboard/catalog", { cache: "no-store" }).then(function (r) { return r.json(); }),
        ]);
        setSummary(results[0]);
        setHistory((results[1] && results[1].entries) || []);
        if (results[2]) {
          if (Array.isArray(results[2].all) && results[2].all.length) setMountAll(results[2].all);
          setMountSel(Array.isArray(results[2].families) && results[2].families.length ? results[2].families : REA_UI_FAMILIES.slice());
        }
        if (results[3] && results[3].builtAt) {
          setCatalog(results[3]);
        } else {
          rebuildCatalog();
        }
      } catch (e) {
        setPageErr("加载失败: " + String((e && e.message) || e));
      }
    })();
  }, []);

  function sleepJs(ms) {
    return new Promise(function (res) { setTimeout(res, ms); });
  }

  async function rebuildCatalog() {
    setCatalogBusy(true);
    setCatalogMsg("构建目录中… 逐一探测 18 个工具族（首次约 1 分钟，结果缓存于 ~/.dsh/rea-dashboard/catalog.json）");
    try {
      var r = await fetch("/api/rea-dashboard/catalog", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ force: true }),
      });
      if (r.status === 409 || r.status === 202) {
        for (var i = 0; i < 80; i++) {
          await sleepJs(3000);
          var c = await fetch("/api/rea-dashboard/catalog", { cache: "no-store" }).then(function (x) { return x.json(); });
          if (c && c.builtAt) {
            setCatalog(c);
            setCatalogMsg("");
            return;
          }
        }
        setCatalogMsg("目录构建等待超时，请稍后重试");
        return;
      }
      var j = await r.json();
      if (!r.ok) throw new Error(j.error || String(r.status));
      setCatalog(j);
      setCatalogMsg("");
    } catch (e) {
      setCatalogMsg("目录构建失败: " + String((e && e.message) || e));
    } finally {
      setCatalogBusy(false);
    }
  }

  async function runProbe() {
    setProbe({ loading: true });
    try {
      var r = await fetch("/api/mcpManager/probe", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ type: "client-request", rpcId: "rea-dashboard", method: "mcpManager/probe", payload: { args: { name: "rea" } } }),
      });
      var j = await r.json();
      var value = j && j.result && j.result.value ? j.result.value : null;
      setProbe(value || { ok: false, message: "响应格式异常" });
    } catch (e) {
      setProbe({ ok: false, message: String((e && e.message) || e) });
    }
  }

  async function runDoctor() {
    setDoctor({ loading: true });
    try {
      var r = await fetch("/api/rea-dashboard/doctor", { method: "POST", headers: { "content-type": "application/json" }, body: "{}" });
      setDoctor(await r.json());
    } catch (e) {
      setDoctor({ error: String((e && e.message) || e) });
    }
  }

  async function runAnalyze() {
    var p = target.trim();
    if (!p || running) return;
    setRunning(true);
    setRunMsg("分析中… 大文件可能需要几分钟");
    setPageErr("");
    try {
      var r = await fetch("/api/rea-dashboard/analyze", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ path: p }),
      });
      var j = await r.json();
      if (!r.ok) throw new Error(j.error || String(r.status));
      setRunMsg(j.ok ? "完成 · procedures=" + j.procedureCount + " · strings=" + j.stringCount + " · " + Math.round(j.durationMs / 1000) + "s" : "失败: " + (j.error || "未知"));
      var hist = await fetch("/api/rea-dashboard/history", { cache: "no-store" }).then(function (x) { return x.json(); });
      setHistory((hist && hist.entries) || []);
    } catch (e) {
      setRunMsg("");
      setPageErr("分析失败: " + String((e && e.message) || e));
    }
    setRunning(false);
  }

  function toggleFamily(f, on) {
    setMountSel(function (prev) {
      var cur = (prev || REA_UI_FAMILIES.slice()).slice();
      if (on) {
        if (cur.indexOf(f) === -1) cur.push(f);
      } else {
        var ix = cur.indexOf(f);
        if (ix >= 0) cur.splice(ix, 1);
      }
      return cur;
    });
  }

  async function saveMount() {
    if (mountBusy) return;
    var sel = mountSel || REA_UI_FAMILIES.slice();
    if (!sel.length) {
      setMountMsg("至少选择一个工具族");
      return;
    }
    setMountBusy(true);
    setMountMsg("");
    var t0 = Date.now();
    try {
      var r = await fetch("/api/rea-dashboard/mount", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ families: sel }),
      });
      var j = await r.json();
      if (!r.ok) throw new Error(j.error || String(r.status));
      setRestarting(true);
      setMountMsg("已写入挂载配置并更新 cordis.patch.yml，正在重启 dsh web 子进程…");
      var want = sel.slice().sort().join(",");
      while (Date.now() - t0 < 240000) {
        await sleepJs(4000);
        var s = await fetch("/api/rea-dashboard/summary", { cache: "no-store" }).then(function (x) { return x.json(); });
        if (s && s.restarting === false) {
          var eff = s.env && s.env.REA_MCP_TOOL_FAMILIES
            ? s.env.REA_MCP_TOOL_FAMILIES.split(",").map(function (x) { return x.trim(); }).filter(Boolean).sort().join(",")
            : "";
          if (eff === want) {
            setRestarting(false);
            setMountMsg("已生效 —— 当前挂载 " + s.env.REA_MCP_TOOL_FAMILIES);
            setSummary(s);
            return;
          }
        }
        setMountMsg("重启中… 已等待 " + Math.round((Date.now() - t0) / 1000) + " 秒（桌面端完成后会自动刷新页面）");
      }
      setMountMsg("重启等待超时（240s），可手动重启应用后查看");
    } catch (e) {
      setRestarting(false);
      setMountMsg("挂载失败: " + String((e && e.message) || e));
    } finally {
      setMountBusy(false);
    }
  }

  function dot(state) {
    return h("i", { className: "dshrea-dot " + state, key: "d" + state });
  }
  var tools = (probe && probe.toolNames) || [];
  var needle = filter.trim().toLowerCase();
  var toolList = needle ? tools.filter(function (n) { return n.toLowerCase().indexOf(needle) !== -1; }) : tools;
  var kuna = summary && summary.kuna ? summary.kuna : null;
  var kunaState = kuna && kuna.exists && kuna.specsOk ? "ok" : kuna && kuna.exists ? "warn" : "bad";
  var engines = (summary && Array.isArray(summary.engines) && summary.engines) || [];
  var engineInstalled = engines.filter(function (e) { return e.installed; }).length;

  var provMap = {};
  var catFams = (catalog && catalog.families) || [];
  engines.forEach(function (e) {
    provMap[e.id] = { available: e.installed, version: e.version, detail: e.detail };
  });
  if (catalog && catalog.providers) {
    catalog.providers.forEach(function (p) {
      if (!provMap[p.id]) provMap[p.id] = p;
    });
  }
  var catNeedle = catFilter.trim().toLowerCase();
  var catTotal = 0;
  catFams.forEach(function (f) { catTotal += f.toolCount || 0; });
  var mountCounts = {};
  catFams.forEach(function (f) { mountCounts[f.id] = f.toolCount; });
  var effective = summary && summary.env && summary.env.REA_MCP_TOOL_FAMILIES
    ? summary.env.REA_MCP_TOOL_FAMILIES.split(",").map(function (x) { return x.trim(); }).filter(Boolean)
    : [];
  var mountedSet = summary && Array.isArray(summary.mounted) ? summary.mounted : null;
  var sel = mountSel || [];

  function providerPills(fam) {
    var out = [];
    if (fam.external && fam.external.length) {
      fam.external.forEach(function (p) {
        var pv = provMap[p];
        out.push(h(
          "span",
          { className: "dshrea-pill", key: "pill-" + fam.id + "-" + p },
          dot(pv ? (pv.available ? "ok" : "bad") : "mute"),
          p,
          pv && pv.version ? h("span", { className: "dshrea-count" }, pv.version) : null,
          pv && !pv.available ? h("span", { className: "dshrea-count" }, "未安装") : null
        ));
      });
    } else {
      out.push(h("span", { className: "dshrea-pill", key: "pill-" + fam.id + "-builtin" }, dot("ok"), "REA 内置"));
    }
    return out;
  }

  function famSection(fam) {
    var all = fam.tools || [];
    var list = catNeedle
      ? all.filter(function (t) {
          return t.name.toLowerCase().indexOf(catNeedle) !== -1 || String(t.description || "").toLowerCase().indexOf(catNeedle) !== -1;
        })
      : all;
    if (catNeedle && !list.length) return null;
    return h(
      "div",
      { className: "dshrea-fam", key: "fam-" + fam.id },
      h(
        "div",
        { className: "dshrea-fam-head" },
        dot(list.length ? "ok" : "warn"),
        h("span", { className: "dshrea-fam-name" }, fam.id),
        h("span", { className: "dshrea-tag" }, list.length + " 个工具"),
        h("span", { className: "dshrea-tag" }, "位置: " + (fam.external && fam.external.length ? fam.external.join(" / ") : "REA 进程内")),
        providerPills(fam)
      ),
      list.map(function (t) {
        return h(
          "div",
          { className: "dshrea-tool-row", key: fam.id + "-" + t.name, title: t.description || "" },
          h("span", { className: "dshrea-tool-name" }, t.name),
          h("span", { className: "dshrea-tool-desc" }, t.description || "")
        );
      })
    );
  }

  function catalogCard() {
    return h(
      "div",
      { className: "dshrea-card dshrea-wide", key: "catalog-card" },
      h(
        "h3",
        null,
        dot(catalog && catalog.builtAt ? "ok" : "warn"),
        "工具目录",
        h(
          "span",
          { className: "dshrea-tag" },
          catalog && catalog.builtAt
            ? "构建于 " + catalog.builtAt.slice(0, 19).replace("T", " ") + " · 共 " + catTotal + " 个工具 / " + catFams.length + " 族"
            : "尚未构建"
        )
      ),
      h(
        "div",
        { className: "dshrea-actions", style: { marginTop: "0" } },
        h("input", { className: "dshrea-input", style: { maxWidth: "320px" }, placeholder: "搜索工具名或描述…", value: catFilter, onChange: function (e) { setCatFilter(e.target.value); } }),
        h("button", { className: "dshrea-btn", onClick: rebuildCatalog, disabled: catalogBusy }, catalogBusy ? "构建中…" : "重建目录")
      ),
      catalogMsg ? h("div", { className: "dshrea-msg" }, catalogMsg) : null,
      catalog && catalog.builtAt
        ? catFams.map(famSection)
        : h("p", { className: "dshrea-msg" }, "目录未构建 —— 点击「重建目录」逐一探测全部工具族（首次约 1 分钟，之后走缓存）。")
    );
  }

  function mountCard() {
    if (!mountSel) {
      return h("div", { className: "dshrea-card dshrea-wide", key: "mount-card" }, h("h3", null, "挂载管理"), h("p", { className: "dshrea-msg" }, "读取挂载配置…"));
    }
    return h(
      "div",
      { className: "dshrea-card dshrea-wide", key: "mount-card" },
      h("h3", null, dot(restarting ? "warn" : "ok"), "挂载管理", restarting ? h("span", { className: "dshrea-tag" }, "重启中…") : null),
      h(
        "p",
        { className: "dshrea-sub" },
        "把选中的工具族挂载到 REA MCP 服务：保存后写入 mount.json 并重写 cordis.patch.yml，随后自动重启 dsh web 子进程（约 1–2 分钟，桌面端完成后自动刷新页面）。当前生效：",
        h("b", null, effective.join(", ") || "默认"),
        " · ",
        effective.length,
        " 个工具族"
      ),
      h(
        "div",
        { className: "dshrea-checks" },
        mountAll.map(function (f) {
          var on = sel.indexOf(f) !== -1;
          var mounted = mountedSet && mountedSet.indexOf(f) !== -1;
          return h(
            "label",
            { className: "dshrea-check" + (on ? " on" : ""), key: "chk-" + f },
            h("input", { type: "checkbox", checked: on, onChange: function (e) { toggleFamily(f, e.target.checked); } }),
            h("span", { className: "dshrea-fam-name" }, f),
            h("span", { className: "dshrea-count" }, mountCounts[f] != null ? mountCounts[f] + " 工具" : "—"),
            mounted ? h("span", { className: "dshrea-tag" }, "已挂载") : null
          );
        })
      ),
      h(
        "div",
        { className: "dshrea-actions" },
        h("button", { className: "dshrea-btn", onClick: function () { setMountSel(mountAll.slice()); }, disabled: mountBusy }, "全选（" + mountAll.length + " 族 · " + catTotal + " 工具）"),
        h("button", { className: "dshrea-btn", onClick: function () { setMountSel(REA_UI_DEFAULT.slice()); }, disabled: mountBusy }, "恢复默认组合"),
        h("button", { className: "dshrea-btn dshrea-btn-primary", onClick: saveMount, disabled: mountBusy || restarting }, mountBusy ? "应用中…" : "保存并挂载"),
        h("button", { className: "dshrea-btn", onClick: rebuildCatalog, disabled: catalogBusy }, catalogBusy ? "构建中…" : "重建工具目录")
      ),
      mountMsg ? h("div", { className: "dshrea-msg" }, mountMsg) : null,
      h("p", { className: "dshrea-note" }, "说明：挂载决定 MCP 客户端可见的工具范围（REA_MCP_TOOL_FAMILIES）。目录中的「位置」标注每个工具由哪个后端执行：REA 进程内实现，或 Kuna / Ghidra / IDA / JADX / Frida / Apktool / ADB 等外部引擎（圆点标示该引擎是否已安装）。")
    );
  }

  return h(
    "div",
    { className: "dshrea-page" },
    h("style", null, REA_PAGE_CSS),
    h(
      "div",
      { className: "dshrea-head" },
      h("span", { className: "dshrea-glyph" }, ReaDashPanelIcon({ size: 20 })),
      h(
        "div",
        null,
        h("h1", null, "REA 仪表盘"),
        h("p", { className: "dshrea-sub" }, "REA (Reverse Engineer Anything) 逆向工作台 —— MCP 状态、引擎健康、工具目录、挂载管理、快速分析与历史")
      )
    ),
    pageErr ? h("div", { className: "dshrea-card" }, h("p", { className: "dshrea-msg" }, pageErr)) : null,
    restarting
      ? h(
          "div",
          { className: "dshrea-card dshrea-wide", style: { borderColor: "var(--dshrea-warn)" } },
          h("p", { className: "dshrea-msg" }, "dsh web 子进程重启中 —— 挂载配置应用期间页面请求会被暂缓，完成后自动刷新。")
        )
      : null,
    h(
      "div",
      { className: "dshrea-grid" },
      h(
        "div",
        { className: "dshrea-card" },
        h("h3", null, dot(summary && summary.registered ? "ok" : "bad"), "REA MCP 服务"),
        summary
          ? h(
              "div",
              null,
              h("div", { className: "dshrea-row" }, "注册状态 ", h("b", null, summary.registered ? "已注册" : "未注册")),
              h("div", { className: "dshrea-row" }, "Node 运行时 ", h("b", null, summary.nodeRuntime ? summary.nodeRuntime.current : "?")),
              h("div", { className: "dshrea-row" }, "工具族 ", h("b", null, summary.env && summary.env.REA_MCP_TOOL_FAMILIES ? summary.env.REA_MCP_TOOL_FAMILIES : "默认（285 工具）")),
              h("div", { className: "dshrea-row" }, "挂载配置 ", h("b", null, mountedSet ? mountedSet.join(", ") : "未持久化（使用默认组合）")),
              h("div", { className: "dshrea-mono" }, summary.command || ""),
              h(
                "div",
                { className: "dshrea-actions" },
                h("button", { className: "dshrea-btn dshrea-btn-primary", onClick: runProbe }, probe && probe.loading ? "探测中…" : "重新探测")
              )
            )
          : h("p", { className: "dshrea-msg" }, "读取中…"),
        probe && !probe.loading
          ? h(
              "div",
              { className: "dshrea-msg" },
              "探测: ",
              probe.ok ? "连通" : "失败",
              tools.length ? " · " + tools.length + " 个工具" : "",
              probe.durationMs ? " · " + probe.durationMs + "ms" : "",
              probe.message ? " · " + probe.message : ""
            )
          : null,
        tools.length
          ? h(
              "div",
              null,
              h("input", { className: "dshrea-input", placeholder: "过滤工具名…", value: filter, onChange: function (e) { setFilter(e.target.value); } }),
              h(
                "div",
                { className: "dshrea-list", style: { marginTop: "8px" } },
                toolList.map(function (n) { return h("div", { key: n, className: "dshrea-row dshrea-mono" }, n); })
              )
            )
          : null
      ),
      h(
        "div",
        { className: "dshrea-card" },
        h("h3", null, dot(kunaState), "逆向引擎", engines.length ? h("span", { className: "dshrea-tag" }, engines.length + " 个外部引擎") : null),
        kuna
          ? h(
              "div",
              null,
              h("div", { className: "dshrea-row" }, "Kuna ", h("b", null, kuna.version || (kuna.exists ? "已安装" : "未安装"))),
              h("div", { className: "dshrea-row" }, "SLEIGH 规格 ", h("b", null, kuna.specsOk ? "已就位" : "缺失")),
              h("div", { className: "dshrea-mono" }, kuna.exe),
              h(
                "div",
                { className: "dshrea-actions" },
                h("button", { className: "dshrea-btn", onClick: runDoctor }, doctor && doctor.loading ? "体检中…" : "运行体检")
              )
            )
          : h("p", { className: "dshrea-msg" }, "读取中…"),
        engines.length
          ? h(
              "div",
              null,
              h("div", { className: "dshrea-row" }, "外部引擎 ", h("b", null, engineInstalled + " / " + engines.length + " 已安装")),
              h(
                "div",
                { className: "dshrea-list", style: { marginTop: "8px", maxHeight: "300px" } },
                engines.map(function (e) {
                  var state = e.installed ? "ok" : e.detail && e.detail.indexOf("未体检") === 0 ? "warn" : "bad";
                  return h(
                    "div",
                    { key: e.id, className: "dshrea-row", title: e.detail || "" },
                    dot(state),
                    h("b", null, e.id),
                    e.version ? h("span", { className: "dshrea-tag" }, e.version) : null,
                    e.installed ? null : h("span", { className: "dshrea-tag" }, e.detail || "未安装")
                  );
                })
              ),
              catFams.length === REA_UI_FAMILIES.length
                ? (function () {
                    var externalTools = 0;
                    var builtinTools = 0;
                    var builtinFams = 0;
                    catFams.forEach(function (f) {
                      if (f.external && f.external.length) externalTools += f.toolCount || 0;
                      else { builtinTools += f.toolCount || 0; builtinFams += 1; }
                    });
                    return h("p", { className: "dshrea-note" }, "REA 进程内另有 " + builtinTools + " 个内置工具（" + builtinFams + " 个内置族）不依赖任何外部引擎；上方清单是其余 " + externalTools + " 个工具可调用的外部引擎。");
                  })()
                : null
            )
          : null
      ),
      catalogCard(),
      mountCard(),
      h(
        "div",
        { className: "dshrea-card" },
        h("h3", null, "快速分析"),
        h("input", {
          className: "dshrea-input",
          placeholder: "目标文件绝对路径（exe / dll / app.asar 等）",
          value: target,
          onChange: function (e) { setTarget(e.target.value); }
        }),
        h(
          "div",
          { className: "dshrea-actions" },
          h("button", { className: "dshrea-btn dshrea-btn-primary", onClick: runAnalyze, disabled: running }, running ? "分析中…" : "开始分析")
        ),
        runMsg ? h("div", { className: "dshrea-msg" }, runMsg) : null,
        pageErr && pageErr.indexOf("分析失败") === 0 ? h("div", { className: "dshrea-msg" }, pageErr) : null
      ),
      h(
        "div",
        { className: "dshrea-card" },
        h("h3", null, "分析历史"),
        history.length
          ? h(
              "div",
              { className: "dshrea-history" },
              history.map(function (it, i) {
                return h(
                  "div",
                  { key: i, className: "dshrea-hist-row" },
                  dot(it.ok ? "ok" : "bad"),
                  h("span", { className: "dshrea-hist-path", title: it.target }, it.target),
                  h("span", { className: "dshrea-tag" }, it.ok && it.procedureCount != null ? "procs " + it.procedureCount : ""),
                  h("span", { className: "dshrea-tag" }, it.durationMs != null ? Math.round(it.durationMs / 1000) + "s" : ""),
                  h("span", { className: "dshrea-tag" }, it.time ? it.time.slice(0, 19).replace("T", " ") : ""),
                  !it.ok && it.error ? h("span", { className: "dshrea-tag" }, it.error) : null
                );
              })
            )
          : h("p", { className: "dshrea-msg" }, "暂无记录 —— 在上面输入目标路径发起一次分析")
      )
    )
  );
}

function registerReaDashboardPanel(ctx) {
  if (typeof ctx.slots.inject !== "function") return;
  ctx.slots.inject("sidebar.panellist", function () {
    return ctx.slots.register(
      {
        name: "sidebar.panellist",
        id: "dsh-rea-dashboard",
        order: 29,
        label: "REA 仪表盘",
        inject: function () { return {}; },
      },
      ReaDashPanelIcon
    );
  });
  ctx.slots.inject("main", function () {
    return ctx.slots.register(
      {
        name: "main",
        key: "dsh-rea-dashboard",
        priority: -1,
        inject: function () { return {}; },
      },
      ReaDashboardPage
    );
  });
}

registerHarnessFeature({
  id: "rea-dashboard",
  flag: "reaPanel",
  defaultEnabled: true,
  mount: function (ctx) { registerReaDashboardPanel(ctx); },
});
