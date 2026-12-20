import fs from 'node:fs';
import path from 'node:path';
import {
  buildLuminexCanvasRuntimeCode,
  buildLuminexPresetCss,
} from '../../../plugins/theme/lib/luminex-theme.ts';
import {
  DSH_PATCH_VERIFY_ONLY,
  makeDshRep,
  markApplied,
  markMissing,
  writePatchFile,
} from './infra.ts';

/**
 * Rebuild the injected Luminex theme CSS inside the theme package's
 * AppearanceRow.module.css template. The injected block always sits at the tail
 * of that template string, anchored by its first rule, so we can strip the old
 * block and append the current build. Called from BOTH patch paths (fresh bundle
 * and the upgrade/sentinel branch) — the latter returned early for years and was
 * the reason theme/layout edits never reached the page.
 */
function applyLuminexCssToThemeBundle(content: string): string {
  const luminexCss = buildLuminexPresetCss();
  // The injected block always sits at the tail of the template, so it is cut
  // by its own first rule. The old literal anchor stopped matching when that
  // rule grew a stock-mode guard, which left every previous injection in the
  // bundle — stale preset rules then fought the current ones.
  const tailRe = /body(?::not\(\[data-dsh-stock-mode="1"\]\))?\{--dsw-alias-label-dimmed:#646a73!important\}/g;
  const atlasRe = /("src\/client\/AppearanceRow\.module\.css":\{text:context=>`)([^`]*)(`\})/;
  const m = atlasRe.exec(content);
  if (!m) return content;
  // Cut at the FIRST marker: every copy of the injected tail sits behind it,
  // so one cut drops all of them (repeated syncs used to append a new copy
  // each time and leave the retired preset rules behind).
  const prevIdx = m[2].search(tailRe);
  const upstreamCss = prevIdx >= 0 ? m[2].slice(0, prevIdx) : m[2];
  const rebuilt = m[1] + upstreamCss + luminexCss + m[3];
  if (rebuilt === m[0]) return content;
  return content.slice(0, m.index) + rebuilt + content.slice(m.index + m[0].length);
}

/**
 * The preset-3 (浅灰) theme-cube icon, written once as plain JS text so
 * the fresh-bundle rewrite and the already-patched-bundle upgrade can never
 * drift apart.
 */
const PRESET3_GLASS_ICON_FN = [
  'function Preset3GlassIcon() {',
  '	return (0, react_jsx_runtime.jsxs)("span", {',
  '		className: "dsh_preset3_glass_icon",',
  '		"data-testid": "preset3-glass-icon",',
  '		children: [',
  '			(0, react_jsx_runtime.jsx)("span", {',
  '				className: "dsh_preset3_glass_glow",',
  '				"aria-hidden": "true"',
  '			}),',
  '			(0, react_jsx_runtime.jsxs)("svg", {',
  '				className: "dsh_preset3_glass_svg",',
  '				width: "16",',
  '				height: "16",',
  '				viewBox: "0 0 24 24",',
  '				fill: "none",',
  '				children: [',
  '					(0, react_jsx_runtime.jsx)("rect", {',
  '						x: "4",',
  '						y: "4",',
  '						width: "16",',
  '						height: "16",',
  '						rx: "5",',
  '						stroke: "currentColor",',
  '						strokeWidth: "2",',
  '						strokeLinecap: "round",',
  '						strokeLinejoin: "round"',
  '					}),',
  '					(0, react_jsx_runtime.jsx)("path", {',
  '						d: "M7.6 15.2c1.9-3.1 3.6-4.6 5-4.6 1.1 0 2 1 2.7 2.9",',
  '						stroke: "currentColor",',
  '						strokeWidth: "2",',
  '						strokeLinecap: "round"',
  '					})',
  '				]',
  '			})',
  '		]',
  '	});',
  '}',
].join('\n');

/** Indent every non-empty line of a block by the given padding. */
function indentBlock(source: string, pad: string): string {
  return source
    .split('\n')
    .map((line) => (line.length > 0 ? pad + line : line))
    .join('\n');
}

export function patchThemeClient(rootDir: string): void {
  const filePath = path.join(
    rootDir,
    'node_modules',
    '@deepseek-ai',
    'dsh-client-ui-theme',
    'lib',
    'client.js',
  );
  if (!fs.existsSync(filePath)) {
    markMissing('client-ui-theme', filePath);
    return;
  }
  let content = fs.readFileSync(filePath, 'utf8');
  if (content.includes('syncDshLuminexBackground')) {
    let renamed = false;
    // Tooltip matcher in the locale layer — light-gray only. Fresh bundles get
    // the new matcher here; the 2026-12-20 cleanup retired every legacy alias.
    const tip3Old = ': `切换当前界面外观为「${label}」主题配色方案。`,';
    const tip3New =
      ': label.includes("浅灰") || label.includes("Light Gray")\n\t\t\t\t\t\t\t\t\t? "切换至浅灰主题：Aurora 中性底 (#FAF9F6) 上以 16px 模糊与 1.6 倍饱和度的折射玻璃覆盖导航层与输入卡片，靛蓝 (#4F46E5) 为唯一强调色。"\n\t\t\t\t\t\t\t\t\t: `切换当前界面外观为「${label}」主题配色方案。`,';
    if (content.includes(tip3Old) && !content.includes('label.includes("浅灰")')) {
      content = content.replace(tip3Old, tip3New);
      renamed = true;
    }
    // Upgrade: stale/removed theme ids (e.g. preset-1 removed by the CSS strip)
    // must not crash buildSnapshot — fall back to a registered theme instead of
    // throwing "theme registry lost", which dead-locked every UI plugin behind
    // the theme service at boot.
    const snapOld =
      'const active = this.themes.find((t) => t.id === resolvedId);\n\t\t\t\tif (active === void 0) throw new Error(`theme registry lost "${resolvedId}"`);';
    const snapNew =
      'let active = this.themes.find((t) => t.id === resolvedId);\n\t\t\t\tif (active === void 0) active = this.themes.find((t) => t.id === "preset-2") ?? this.themes[0];\n\t\t\t\tif (active === void 0) throw new Error(`theme registry empty`);';
    if (content.includes(snapOld)) {
      content = content.replace(snapOld, snapNew);
      renamed = true;
    }
    // Refresh the injected runtime block too. It carries the theme tooltip
    // copy (and the theme-switch broadcast), and it used to be frozen at the
    // first injection — so a renamed theme kept its old description.
    const runtimeHead = 'syncDshLuminexBackground(themeId) {';
    const runtimeStart = content.indexOf(runtimeHead);
    const snapshotAnchor = '\n\t\t\tbuildSnapshot() {';
    const snapshotAt = content.indexOf(snapshotAnchor, runtimeStart);
    if (runtimeStart >= 0 && snapshotAt > runtimeStart) {
      content =
        content.slice(0, runtimeStart) +
        buildLuminexCanvasRuntimeCode() +
        content.slice(snapshotAt);
      renamed = true;
    }
    // Always refresh the injected theme CSS on already-patched bundles too.
    const cssRefreshed = applyLuminexCssToThemeBundle(content);
    if (cssRefreshed !== content) {
      content = cssRefreshed;
      renamed = true;
    }
    if (renamed && !DSH_PATCH_VERIFY_ONLY) fs.writeFileSync(filePath, content, 'utf8');
    markApplied('client-ui-theme', filePath);
    return;
  }
  const { rep, tracker } = makeDshRep();

  // Repair the old bare primitives identifier left by a previous patch build
  // (alpha.3 bundles name it _deepseek_ai_dsh_client_ui_primitives_client).
  if (content.includes('_deepseek_ai_dsh_client_ui_primitives.Icon')) {
    content = rep(
      content,
      '_deepseek_ai_dsh_client_ui_primitives.Icon',
      '_deepseek_ai_dsh_client_ui_primitives_client.Icon',
      { all: true, label: 'primitives Icon identifier rename (theme)' },
    );
    if (!DSH_PATCH_VERIFY_ONLY) fs.writeFileSync(filePath, content, 'utf8');
  }

  // Inject shared theme CSS into AppearanceRow stylesheet.
  // NOTE: this used to be append-only behind a "first 120 chars already present"
  // sentinel, so the bundle kept the FIRST injected version forever — every later
  // theme/layout edit silently never reached the page (e.g. the -40px sidebar row
  // merge survived several "removals"). Always rebuild the injected tail instead.
  content = applyLuminexCssToThemeBundle(content);

  // Add preset choices (preset-2 极简橙 and preset-3 浅灰) in CUBES & AppearanceRow
  content = rep(content,
    /const CUBES=\[\{id:`light`,labelKey:`appearance\.light`,Icon:_deepseek_ai_dsh_client_ui_primitives_client\.IconLightOutlineMedium\},\{id:`dark`,labelKey:`appearance\.dark`,Icon:_deepseek_ai_dsh_client_ui_primitives_client\.IconDarkOutlineMedium\},\{id:`system`,labelKey:`appearance\.system`,Icon:_deepseek_ai_dsh_client_ui_primitives_client\.IconFollowsystemOutlineMedium\}\];function AppearanceRow\(\{t,setTheme,useStore\}\)\{[\s\S]*?\}(?=function isNullable\()/,
    `		function Preset2NeumorphicIcon() {
			return (0, react_jsx_runtime.jsxs)("span", {
				className: "dsh_preset2_well_icon",
				"data-testid": "preset2-neumorphic-icon",
				children: [
					(0, react_jsx_runtime.jsx)("span", {
						className: "dsh_preset2_well_glow",
						"aria-hidden": "true"
					}),
					(0, react_jsx_runtime.jsxs)("svg", {
						className: "dsh_preset2_well_svg",
						width: "16",
						height: "16",
						viewBox: "0 0 24 24",
						fill: "none",
						children: [
							(0, react_jsx_runtime.jsx)("rect", {
								x: "4",
								y: "4",
								width: "16",
								height: "16",
								rx: "5",
								stroke: "currentColor",
								strokeWidth: "2",
								strokeLinecap: "round",
								strokeLinejoin: "round"
							}),
							(0, react_jsx_runtime.jsx)("circle", {
								cx: "12",
								cy: "12",
								r: "3",
								stroke: "#FF6A2B",
								strokeWidth: "2",
								strokeLinecap: "round"
							})
						]
					})
				]
			});
		}
${indentBlock(PRESET3_GLASS_ICON_FN, `\t\t`)}
		const CUBES = [
			{
				id: "light",
				labelKey: "appearance.light",
				Icon: _deepseek_ai_dsh_client_ui_primitives_client.IconLightOutlineMedium
			},
			{
				id: "dark",
				labelKey: "appearance.dark",
				Icon: _deepseek_ai_dsh_client_ui_primitives_client.IconDarkOutlineMedium
			},
			{
				id: "system",
				labelKey: "appearance.system",
				Icon: _deepseek_ai_dsh_client_ui_primitives_client.IconFollowsystemOutlineMedium
			},
			{
				id: "preset-2",
				labelKey: "appearance.light",
				zhLabel: "极简橙",
				enLabel: "Minimal Orange",
				Icon: Preset2NeumorphicIcon
			},
			{
				id: "preset-3",
				labelKey: "appearance.system",
				zhLabel: "浅灰",
				enLabel: "Light Gray",
				Icon: Preset3GlassIcon
			}
		];
		/**
		* Render the Appearance row.
		* @param props - composed slot props.
		* @returns the row element tree.
		*/
		function AppearanceRow({ t, setTheme, useStore }) {
			const preference = useStore((s) => s.preference);
			const isZh = t("appearance.title") === "外观";
			return (0, react_jsx_runtime.jsxs)("div", {
				className: AppearanceRow_module_css_default.group,
				children: [(0, react_jsx_runtime.jsx)("div", {
					className: AppearanceRow_module_css_default.title,
					children: t("appearance.title")
				}), (0, react_jsx_runtime.jsx)("div", {
					className: AppearanceRow_module_css_default.cubeRow,
					children: CUBES.map(({ id, labelKey, zhLabel, enLabel, Icon }) => (0, react_jsx_runtime.jsxs)("button", {
						type: "button",
						className: clsx(AppearanceRow_module_css_default.themeCube, preference === id && AppearanceRow_module_css_default.selected),
						"aria-pressed": preference === id,
						onClick: () => {
							setTheme(id);
						},
						children: [(0, react_jsx_runtime.jsx)(Icon, { setTheme }), zhLabel ? (isZh ? zhLabel : enLabel) : t(labelKey)]
					}, id))
				})]
			});
		}`,
  );

  // Give the preset cubes their own theme description in the upstream tooltip
  // (fresh bundles have no preset-specific copy yet).
  const themeTipOld = ': `切换当前界面外观为「${label}」主题配色方案。`,';
  const themeTipNew =
    ': label.includes("浅灰") || label.includes("Light Gray")\n\t\t\t\t\t\t\t\t\t? "切换至浅灰主题：Aurora 中性底 (#FAF9F6) 上以 16px 模糊与 1.6 倍饱和度的折射玻璃覆盖导航层与输入卡片，靛蓝 (#4F46E5) 为唯一强调色。"\n\t\t\t\t\t\t\t\t\t\t: `切换当前界面外观为「${label}」主题配色方案。`,';
    if (content.includes(themeTipOld) && !content.includes('label.includes("浅灰")')) {
    content = content.replace(themeTipOld, themeTipNew);
  }
  const luminexRuntimeCode = buildLuminexCanvasRuntimeCode();
  content = rep(content,
    /buildSnapshot\(\)\{const resolvedId=this\.preference===`system`\?this\.media\?\.matches===true\?`dark`:`light`:this\.preference;const active=this\.themes\.find\(t=>t\.id===resolvedId\);if\(active===void 0\)throw new Error\(`theme registry lost "\$\{resolvedId\}"`\);return Object\.freeze\(\{preference:this\.preference,fontSizes:this\.fontSizes,fontFamilies:this\.fontFamilies,active:this\.composeActive\(active\),themes:Object\.freeze\(\[\.\.\.this\.themes\]\),revision:this\.revision\}\)\}/,
    `${luminexRuntimeCode}
			buildSnapshot() {
				const resolvedId = this.preference === "system" ? this.media?.matches === true ? "dark" : "light" : this.preference;
				let active = this.themes.find((t) => t.id === resolvedId);
				if (active === void 0) active = this.themes.find((t) => t.id === "preset-2") ?? this.themes[0];
				if (active === void 0) throw new Error(\`theme registry empty\`);
				this.syncDshLuminexBackground(active.id);
				return Object.freeze({
					preference: this.preference,
					fontSizes: this.fontSizes,
					fontFamilies: this.fontFamilies,
					active: this.composeActive(active),
					themes: Object.freeze([...this.themes]),
					revision: this.revision
				});
			}`,
  );

  writePatchFile('client-ui-theme', filePath, content, [
    'syncDshLuminexBackground',
    'function AppearanceRow({ t, setTheme, useStore })',
  ], tracker);
}
