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
const PRESET3_LIGHT_GRAY_ICON_FN = [
  'function Preset3LightGrayIcon() {',
  '	return (0, react_jsx_runtime.jsx)("span", {',
  '		className: "dsh_preset3_cube_icon",',
  '		"data-testid": "preset3-cube-icon",',
  '		children: (0, react_jsx_runtime.jsxs)("svg", {',
  '			className: "dsh_preset3_cube_svg",',
  '			width: "16",',
  '			height: "16",',
  '			viewBox: "0 0 24 24",',
  '			fill: "none",',
  '			children: [',
  '				(0, react_jsx_runtime.jsx)("rect", {',
  '					x: "4",',
  '					y: "4",',
  '					width: "16",',
  '					height: "16",',
  '					rx: "4",',
  '					stroke: "currentColor",',
  '					strokeWidth: "1.8"',
  '				}),',
  '				(0, react_jsx_runtime.jsx)("line", {',
  '					x1: "10",',
  '					y1: "4.5",',
  '					x2: "10",',
  '					y2: "19.5",',
  '					stroke: "currentColor",',
  '					strokeWidth: "1.6"',
  '				})',
  '			]',
  '		})',
  '	});',
  '}',
].join('\n');

/**
 * The preset-4 (新拟态) theme-cube icon, styled after Style #02 (`02-neumorphism.html`)
 * convex tactile squircle with soft blue-purple glow ring.
 */
const PRESET4_NEUMORPHISM_ICON_FN = [
  'function Preset4NeumorphismIcon() {',
  '	return (0, react_jsx_runtime.jsxs)("span", {',
  '		className: "dsh_preset4_cube_icon",',
  '		"data-testid": "preset4-neumorphism-icon",',
  '		children: [',
  '			(0, react_jsx_runtime.jsx)("span", {',
  '				className: "dsh_preset4_cube_glow",',
  '				"aria-hidden": "true"',
  '			}),',
  '			(0, react_jsx_runtime.jsxs)("svg", {',
  '				className: "dsh_preset4_cube_svg",',
  '				width: "16",',
  '				height: "16",',
  '				viewBox: "0 0 24 24",',
  '				fill: "none",',
  '				children: [',
  '					(0, react_jsx_runtime.jsx)("rect", {',
  '						x: "3.5",',
  '						y: "3.5",',
  '						width: "17",',
  '						height: "17",',
  '						rx: "5.5",',
  '						stroke: "currentColor",',
  '						strokeWidth: "1.8"',
  '					}),',
  '					(0, react_jsx_runtime.jsx)("circle", {',
  '						cx: "12",',
  '						cy: "12",',
  '						r: "3.5",',
  '						stroke: "currentColor",',
  '						strokeWidth: "2"',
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
    // Upgrade any legacy Preset3GlassIcon definition & cube reference to Preset3LightGrayIcon.
    const nextCubeFn = indentBlock(PRESET3_LIGHT_GRAY_ICON_FN, '\t\t');
    const legacyCubeRe = /\t\tfunction Preset3GlassIcon\(\) \{[\s\S]*?\n\t\t\}/;
    if (legacyCubeRe.test(content)) {
      content = content.replace(legacyCubeRe, nextCubeFn);
      renamed = true;
    } else {
      const currentCubeRe = /\t\tfunction Preset3LightGrayIcon\(\) \{[\s\S]*?\n\t\t\}/;
      const curMatch = currentCubeRe.exec(content);
      if (curMatch && curMatch[0] !== nextCubeFn) {
        content = content.replace(currentCubeRe, nextCubeFn);
        renamed = true;
      }
    }
    if (content.includes('Icon: Preset3GlassIcon')) {
      content = content.replace('Icon: Preset3GlassIcon', 'Icon: Preset3LightGrayIcon');
      renamed = true;
    }
    // Ensure Preset4NeumorphismIcon and the preset-4 cube entry exist in already-patched bundles.
    const preset4Fn = indentBlock(PRESET4_NEUMORPHISM_ICON_FN, '\t\t');
    const existingPreset4Re = /\t\tfunction Preset4NeumorphismIcon\(\) \{[\s\S]*?\n\t\t\}/;
    const p4Match = existingPreset4Re.exec(content);
    if (p4Match) {
      if (p4Match[0] !== preset4Fn) {
        content = content.replace(existingPreset4Re, preset4Fn);
        renamed = true;
      }
    } else if (content.includes('const CUBES = [')) {
      content = content.replace('\t\tconst CUBES = [', `${preset4Fn}\n\t\tconst CUBES = [`);
      renamed = true;
    }
    const cubesPreset3Tail =
      '\t\t\t{\n\t\t\t\tid: "preset-3",\n\t\t\t\tlabelKey: "appearance.system",\n\t\t\t\tzhLabel: "浅灰",\n\t\t\t\tenLabel: "Light Gray",\n\t\t\t\tIcon: Preset3LightGrayIcon\n\t\t\t}\n\t\t];';
    const cubesPreset4Tail =
      '\t\t\t{\n\t\t\t\tid: "preset-3",\n\t\t\t\tlabelKey: "appearance.system",\n\t\t\t\tzhLabel: "极简灰",\n\t\t\t\tenLabel: "Minimal Gray",\n\t\t\t\tIcon: Preset3LightGrayIcon\n\t\t\t},\n\t\t\t{\n\t\t\t\tid: "preset-4",\n\t\t\t\tlabelKey: "appearance.preset4",\n\t\t\t\tzhLabel: "浅灰",\n\t\t\t\tenLabel: "Light Gray",\n\t\t\t\tIcon: Preset4NeumorphismIcon\n\t\t\t}\n\t\t];';
    if (content.includes(cubesPreset3Tail) && !content.includes('id: "preset-4"')) {
      content = content.replace(cubesPreset3Tail, cubesPreset4Tail);
      renamed = true;
    } else {
      const p3LegacyRe =
        /(id:\s*"preset-3",\s*labelKey:\s*"[^"]+",\s*)zhLabel:\s*"浅灰",\s*enLabel:\s*"Light Gray"/;
      if (p3LegacyRe.test(content)) {
        content = content.replace(p3LegacyRe, '$1zhLabel: "极简灰",\n\t\t\t\tenLabel: "Minimal Gray"');
        renamed = true;
      }
      const p4LegacyRe =
        /(id:\s*"preset-4",\s*labelKey:\s*"[^"]+",\s*)zhLabel:\s*"(?:新拟态|默认精修|默认拟物|极简白)",\s*enLabel:\s*"(?:Neumorphism|Refined Default|Default Neumorphism|Minimal White)"/;
      if (p4LegacyRe.test(content)) {
        content = content.replace(p4LegacyRe, '$1zhLabel: "浅灰",\n\t\t\t\tenLabel: "Light Gray"');
        renamed = true;
      }
    }
    // Tooltip matcher in the locale layer — preset-3 and preset-4 descriptions.
    const tip3Desc =
      '"切换至极简灰主题：极简中性浅灰建筑感配色，明确边框分隔各功能区，单层轻投影与系统默认字体。"';
    const tip4Desc =
      '"切换至浅灰主题：保持默认组件形态与全铺布局，以清晰浅雾灰与纯黑白灰构成极简三色调，叠加顶部白色浮雕高光与立体阴影。"';
    const tip3Old = ': `切换当前界面外观为「${label}」主题配色方案。`,';
    const tip34New =
      `: label.includes("极简灰") || label.includes("Minimal Gray")\n\t\t\t\t\t\t\t\t\t? ${tip3Desc}\n\t\t\t\t\t\t\t\t\t: label.includes("浅灰") || label.includes("Light Gray")\n\t\t\t\t\t\t\t\t\t\t? ${tip4Desc}\n\t\t\t\t\t\t\t\t\t\t: \`切换当前界面外观为「\${label}」主题配色方案。\`,`;
    if (content.includes(tip3Old) && !content.includes('label.includes("极简灰")') && !content.includes('label.includes("浅灰")')) {
      content = content.replace(tip3Old, tip34New);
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
${indentBlock(PRESET3_LIGHT_GRAY_ICON_FN, `\t\t`)}
${indentBlock(PRESET4_NEUMORPHISM_ICON_FN, `\t\t`)}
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
				zhLabel: "极简灰",
				enLabel: "Minimal Gray",
				Icon: Preset3LightGrayIcon
			},
			{
				id: "preset-4",
				labelKey: "appearance.preset4",
				zhLabel: "浅灰",
				enLabel: "Light Gray",
				Icon: Preset4NeumorphismIcon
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
    ': label.includes("极简灰") || label.includes("Minimal Gray")\n\t\t\t\t\t\t\t\t\t? "切换至极简灰主题：极简中性浅灰建筑感配色，明确边框分隔各功能区，单层轻投影与系统默认字体。"\n\t\t\t\t\t\t\t\t\t: label.includes("浅灰") || label.includes("Light Gray")\n\t\t\t\t\t\t\t\t\t\t? "切换至浅灰主题：保持默认组件形态与全铺布局，以清晰浅雾灰与纯黑白灰构成极简三色调，叠加顶部白色浮雕高光与立体阴影。"\n\t\t\t\t\t\t\t\t\t\t: `切换当前界面外观为「${label}」主题配色方案。`,';
  if (content.includes(themeTipOld) && !content.includes('label.includes("极简灰")')) {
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
