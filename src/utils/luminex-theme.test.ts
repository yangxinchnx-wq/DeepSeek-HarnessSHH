import test from 'node:test';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import {
  PRESET2_ID,
  PRESET2_THEME_TOKENS,
  PRESET3_ID,
  PRESET3_THEME_TOKENS,
  PRESET3_GLASS_TOKENS,
  PRESET4_ID,
  PRESET4_THEME_TOKENS,
  buildPreset2Css,
  buildPreset3Css,
  buildPreset4Css,
  buildLuminexPresetCss,
  buildLuminexCanvasRuntimeCode,
} from './luminex-theme.ts';

test('buildPreset2Css implements Soft Neumorphism + Frosted Acrylic Light Mode Only with #FF6A2B Subsurface Warm Glow and concentric geometry', () => {
  const css = buildPreset2Css();
  assert.ok(css.includes(`body[data-dsh-theme-id="${PRESET2_ID}"]`));
  assert.ok(css.includes('linear-gradient(135deg,#E4E4E6 0%,#EAEAEF 100%)'), 'Canvas must use 135deg #E4E4E6 to #EAEAEF gradient');
  assert.ok(css.includes('#EFEFF2'), 'Main surface must use #EFEFF2');
  assert.ok(css.includes('#DCDCE0'), 'Recessed wells and input bases must use #DCDCE0');
  assert.ok(css.includes('#FF6A2B'), 'Subsurface warm glow must use #FF6A2B');
  assert.ok(css.includes('filter:blur(12px)'), 'Subsurface warm glow must use blur(12px)');
  assert.ok(css.includes('cubic-bezier(.22,1,.36,1)'), 'Micro-interactions must use spring damping curve cubic-bezier(.22,1,.36,1)');
  assert.ok(css.includes('border-radius:32px!important'), 'Main surface card must use 32px concentric radius');
  assert.ok(css.includes('border-radius:9999px!important'), 'Buttons and pills must use full pill radius');
  assert.equal(PRESET2_THEME_TOKENS['--dsw-alias-label-primary'], '#2B2D38');
  assert.equal(PRESET2_THEME_TOKENS['--dsw-alias-label-secondary'], '#6E7180');
  assert.equal(PRESET2_THEME_TOKENS['--dsw-alias-label-tertiary'], '#9E9FA8');
  assert.equal(PRESET2_THEME_TOKENS['--dsw-alias-menu-icon'], '#2B2D38');
  assert.ok(
    css.includes('radial-gradient(36% 60% at 50% 50%,rgba(255,112,51,0.58)') &&
      css.includes('radial-gradient(50% 24% at 50% 50%,rgba(255,112,51,0.54)') &&
      css.includes('width:94%;height:92%') &&
      css.includes('filter:blur(10px)'),
    'Preset 2 button glow must use feathered 94%-width spindle geometry with soft blur(10px)',
  );
  assert.ok(!css.includes('transition:all'), 'Preset 2 must not use transition:all on backdrop-filter elements to prevent click lag');
  assert.ok(css.includes('.dsh_preset2_well_svg{width:16px!important;height:16px!important'), 'Preset 2 icon SVG must have explicit non-zero dimensions');
});

test('buildPreset3Css implements 液态玻璃 (Liquid Glass): Aurora tokens plus a controlled glass material on the navigation layer and one floating card', () => {
  const css = buildPreset3Css();
  assert.ok(css.includes(`body[data-dsh-theme-id="${PRESET3_ID}"]`));

  // Aurora palette — the single source of truth for this theme.
  assert.ok(
    css.includes('#FAF9F6') && css.includes('#FFFFFF') && css.includes('#1A1A1A') && css.includes('#6B7280') && css.includes('#4F46E5'),
    'Aurora surface, content and accent colours must all be present',
  );
  assert.ok(
    Object.keys(PRESET3_THEME_TOKENS).length > 80,
    'Preset 3 must override the full default-light token set so the whole UI follows the palette',
  );
  assert.equal(PRESET3_THEME_TOKENS['--dsw-alias-bg-base'], '#FAF9F6');
  assert.equal(PRESET3_THEME_TOKENS['--dsw-alias-label-primary'], '#1A1A1A');
  assert.equal(PRESET3_THEME_TOKENS['--dsw-alias-label-secondary'], '#6B7280');
  assert.equal(PRESET3_THEME_TOKENS['--dsw-alias-state-business-primary'], '#4F46E5');
  assert.equal(PRESET3_THEME_TOKENS['--dsw-alias-brand-primary'], '#4F46E5');

  // The glass block from DESIGN.md — one set of numbers, used everywhere.
  assert.equal(PRESET3_GLASS_TOKENS['--glass-blur'], '16px');
  assert.equal(PRESET3_GLASS_TOKENS['--glass-alpha'], '0.14');
  assert.equal(PRESET3_GLASS_TOKENS['--glass-border'], '0.28');
  assert.equal(PRESET3_GLASS_TOKENS['--glass-shadow'], '0.22');
  assert.equal(PRESET3_GLASS_TOKENS['--glass-saturate'], '1.6');
  assert.ok(css.includes('--glass-blur:16px'), 'Glass tokens must be published on the theme root');
  assert.ok(css.includes('backdrop-filter:blur(16px) saturate(1.6)'), 'Glass must use the documented blur + saturate');
  assert.ok(
    css.indexOf('-webkit-backdrop-filter:blur(16px) saturate(1.6)') <
      css.indexOf('backdrop-filter:blur(16px) saturate(1.6)'),
    'The -webkit-backdrop-filter prefix must be written before the unprefixed property',
  );

  // The glass has to be VISIBLE: a white overlay on a light canvas is
  // invisible, so the fill is the cool neutral of the palette at the glass
  // alpha, and a specular rim gives the panel a lit edge.
  assert.ok(
    css.includes('rgba(107, 114, 128, 0.14)'),
    'The glass fill must be the cool neutral tint at the glass alpha, not a white overlay',
  );
  assert.ok(
    !css.includes('background-color:rgba(255,255,255,0.14)'),
    'A white glass overlay on a light canvas reads as nothing at all',
  );
  assert.ok(
    !css.includes("'+'"),
    'The ruleset must not contain string-concat artifacts — an invalid box-shadow is silently dropped by the browser',
  );
  assert.ok(
    css.includes('box-shadow:0 12px 40px rgba(26, 26, 26, 0.22)'),
    'The glass must keep its contact shadow',
  );
  assert.ok(
    css.includes('inset 0 1px 0 rgba(255, 255, 255, 0.95)'),
    'Glass needs a specular rim so the panel reads as glass, not as a grey rectangle',
  );

  // Glass is a controlled exception: the navigation layer + one floating card.
  assert.ok(css.includes('.pI_x6G_sidebarCol{'), 'The sidebar column is the glass navigation layer');
  assert.ok(css.includes('.wSkVaW_header,'), 'The header is the second glass navigation edge');
  assert.ok(css.includes('.uV2eYG_card{'), 'The composer is the one glass floating card');
  const glassRules = css.split('backdrop-filter:blur(16px) saturate(1.6)').length - 1;
  assert.ok(glassRules <= 8, 'Glass must stay a controlled exception, not a house style');

  // No glass on glass, and no body copy on glass.
  const wellRule = css.slice(css.indexOf('.uV2eYG_scroll{'));
  assert.ok(
    !wellRule.slice(0, wellRule.indexOf('}')).includes('backdrop-filter'),
    'The composer input well must stay a solid plate — glass never nests inside glass',
  );
  const tipRule = css.slice(css.indexOf('#dsh-themed-tooltip-card,body[data-dsh-theme-id'));
  assert.ok(
    tipRule.length > 0 && !tipRule.slice(0, tipRule.indexOf('}')).includes('backdrop-filter'),
    'The hover explanation card carries body copy, so it must stay a solid surface',
  );

  // Degradation: no backdrop-filter support, reduced transparency, reduced motion.
  assert.ok(
    css.includes('@supports not ((backdrop-filter:blur(1px)) or (-webkit-backdrop-filter:blur(1px)))'),
    'Glass needs an @supports fallback',
  );
  assert.ok(css.includes('@media (prefers-reduced-transparency:reduce)'), 'Glass needs a reduced-transparency fallback');
  assert.ok(css.includes('@media (prefers-reduced-motion:reduce)'), 'Glass must respect reduced motion');

  // Nothing from the retired Akane palette may survive.
  assert.ok(!/#F44F62|#D23B4F|#302442|#111327|#DCD7D8/.test(css), 'The retired Akane palette must be gone');
  assert.ok(
    css.includes('--dsw-alias-bg-base:#FAF9F6!important'),
    'The Aurora palette must reach the page through the token declarations',
  );
  // Source-level gate: the ruleset itself carries no raw hex — every colour is
  // pulled from the token map, so the palette has exactly one home.
  const source = readFileSync(new URL('./luminex-theme.ts', import.meta.url), 'utf8');
  const regionStart = source.indexOf('export function buildPreset3Css');
  const region = source.slice(regionStart, source.indexOf("].join('');", regionStart));

  assert.ok(
    !/#[0-9a-fA-F]{3,8}\b/.test(region),
    'The preset-3 ruleset must not carry raw hex — colours come from the token map',
  );
  assert.ok(!/#FF6A2B|255,\s*106,\s*43/.test(css), 'Preset 3 must not leak the preset-2 warm orange');
  assert.ok(!css.includes('margin:18px 20px 18px 14px'), 'Preset 3 must not re-impose the stage card margins');
  assert.ok(
    (css.match(/\{/g) ?? []).length === (css.match(/\}/g) ?? []).length,
    'Preset 3 CSS must have balanced braces',
  );
});

test('buildPreset4Css implements Lapis Lazuli as a full LIGHT UI with a 5-role color system', () => {
  const css = buildPreset4Css();
  assert.ok(css.includes(`body[data-dsh-theme-id="${PRESET4_ID}"]`));
  assert.ok(
    css.includes('linear-gradient(135deg,#EEF3F8 0%,#E4E8E4 48%,#D7E1EC 100%)'),
    'Canvas must be a pale-mist light gradient faithful to the swatch card',
  );
  assert.ok(
    css.includes('#19213D') && css.includes('#3E6D8C') && css.includes('#87ADE4') && css.includes('#E4E8E4'),
    'All four swatch-card stops (deep navy, steel blue, bright azure, pale mist) must be present',
  );
  assert.ok(css.includes('linear-gradient(135deg,#3E6D8C 0%,#46759B 55%,#4A7799 100%)'), 'Primary button must use the steel brand gradient with AA white ink');
  assert.ok(css.includes('rgba(62,109,140,0.42)'), 'Steel-blue structural hairlines must be present');
  assert.ok(!/#FF6A2B|255,\s*106,\s*43/.test(css), 'Preset 4 must not leak the preset-2 warm orange');
  assert.ok(!css.includes('backdrop-filter:blur'), 'Preset 4 must avoid backdrop-filter to keep painting cheap');
  // 5-role system: navy ink on pale neutral canvas, steel primary, azure accent.
  assert.equal(PRESET4_THEME_TOKENS['--dsw-alias-label-primary'], '#19213D');
  assert.equal(PRESET4_THEME_TOKENS['--dsw-alias-label-secondary'], '#3E6D8C');
  assert.equal(PRESET4_THEME_TOKENS['--dsw-alias-state-business-primary'], '#87ADE4');
  assert.equal(PRESET4_THEME_TOKENS['--dsw-alias-bg-base'], '#E4E8E4');
  // Status role — cool-leaning success/warning/danger tokens present.
  assert.equal(PRESET4_THEME_TOKENS['--dsw-alias-state-success'], '#2E7D6B');
  assert.equal(PRESET4_THEME_TOKENS['--dsw-alias-state-warning'], '#8A5E28');
  assert.equal(PRESET4_THEME_TOKENS['--dsw-alias-state-danger'], '#B05252');
  // Full-surface coverage: containers, form controls, cards, tabs, menus, tooltip.
  for (const sel of [
    '.wSkVaW_body', '.pI_x6G_sidebarCol', '.uV2eYG_card', '.uV2eYG_scroll',
    '._8HJdBW_themeCube', '.dt-page', '.dsh-ghub-main', 'input',
    '#dsh-themed-tooltip-card', '.dsh-preset-oval-thumb', '.wSkVaW_browserTabActive',
  ]) {
    assert.ok(css.includes(sel), `Full restyle must cover ${sel}`);
  }
  assert.ok(
    (css.match(/\{/g) ?? []).length === (css.match(/\}/g) ?? []).length,
    'Preset 4 CSS must have balanced braces',
  );
});

test('buildLuminexPresetCss includes universal theme-switching, menu icon visibility, and interactive transition animations across all themes', () => {
  const css = buildLuminexPresetCss();
  assert.ok(
    css.includes('body,.pI_x6G_frame,.pI_x6G_sidebarCol,.pI_x6G_centerCol,.pI_x6G_rightbarCol,.wSkVaW_root,.wSkVaW_header,.wSkVaW_headerBlank,.wSkVaW_body,.wSkVaW_scrollBody,.hHd-Xa_root{transition:'),
    'Must include universal layout and surface transitions for all themes',
  );
  assert.ok(
    css.includes('.hHd-Xa_newSession svg,.hHd-Xa_iconButton svg,.hHd-Xa_panelRow svg,.wSkVaW_browserTab svg,.wSkVaW_browserTabAdd svg,._8HJdBW_themeCube svg{flex-shrink:0;visibility:visible!important;opacity:1!important'),
    'Must preserve SVG icon visibility and transitions across all buttons and theme cubes',
  );
  assert.ok(
    css.includes('.yHnPSG_signedOutMenu [role=menuitem]>span:first-child:not(:last-child)'),
    'Must enforce high-contrast icon visibility inside the 3-option More popup menu',
  );
  assert.equal(PRESET2_THEME_TOKENS['--dsw-alias-label-dimmed'], '#6E7180');
  assert.ok(
    css.includes('.zGbnIq_input::placeholder') &&
      css.includes('-webkit-text-fill-color:var(--dsw-alias-label-dimmed'),
    'Must enforce high-contrast placeholder text across all form inputs in every theme',
  );
  assert.ok(
    css.includes('.dsh-preset-oval-scrollbar') &&
      css.includes('.dsh-preset-oval-thumb') &&
      css.includes('rgba(255,106,43,0.34)') &&
      css.includes('border-radius:9999px!important') &&
      !css.includes('scrollbar-width:thin'),
    'Agent preset menu scrollbar must use oval capsule geometry with subtle warm orange accent and must not set scrollbar-width:thin',
  );
  assert.ok(
    css.includes('#dsh-themed-tooltip-card') &&
      css.includes(`body[data-dsh-theme-id="${PRESET2_ID}"] #dsh-themed-tooltip-card`),
    'Must include per-theme floating explanation tooltip styles for Preset 2 and default themes',
  );
  assert.ok(
    !css.includes('preset-1') && !css.includes('dsh_preset1') && !css.includes('dsh_cpt_'),
    'Shared theme CSS must not contain any preset-1 (高级灰) rules',
  );
  const runtimeCode = buildLuminexCanvasRuntimeCode();
  assert.ok(
    runtimeCode.includes('ensureDshUniversalTooltips') &&
      runtimeCode.includes('dsh-themed-tooltip-card') &&
      runtimeCode.includes('data-dsh-tip'),
    'Runtime code must mount universal hover tooltip card across all themes',
  );
  assert.ok(
    runtimeCode.includes('[data-shortcut-modal="settings"]') &&
      runtimeCode.includes('.yHnPSG_root') &&
      runtimeCode.includes('.yHnPSG_signedOutMenu'),
    'Runtime code must suppress hover tooltips on the Settings modal and the bottom-left More button/menu',
  );
  assert.ok(
    !runtimeCode.includes('操作或切换对应选项状态。'),
    'Runtime code must not use generic cookie-cutter fallback tooltip descriptions',
  );
  assert.ok(
    runtimeCode.includes('.dt-page') &&
      runtimeCode.includes('概览 · 待办工单与 24h 触发漏斗') &&
      runtimeCode.includes('来源接入配置 · 多账号机器人与监听范围') &&
      runtimeCode.includes('.dshpp-page') &&
      runtimeCode.includes('状态 · 宿主补丁、25 层自检与版本维护') &&
      runtimeCode.includes('资产测绘 · C段、存活主机、端口与指纹'),
    'Runtime code must provide deep, function-specific hover descriptions for Superagent and dsh-purge controls',
  );
  assert.ok(
    runtimeCode.includes('globalThis.__dshTooltipMaxShows : 200') &&
      runtimeCode.includes('globalThis.__dshTooltipCooldownMs : 0') &&
      runtimeCode.includes('globalThis.__dshTooltipAutoHideMs : 5000') &&
      runtimeCode.includes('__dshTooltipQuotaState') &&
      runtimeCode.includes('data-dsh-tip-member') &&
      runtimeCode.includes('const showMemberTag = Boolean(spec.isMemberTip && spec.tag);'),
    'Runtime code must enforce tooltip quota config, 5s auto-dismiss, and restrict tag badges to specific Bot/Agent items',
  );
  assert.ok(
    css.includes('.hHd-Xa_logoRow > .hHd-Xa_toggle svg,.hHd-Xa_newSession svg,.hHd-Xa_newSession .hHd-Xa_newSessionContent > svg{width:16px!important;height:16px!important') &&
      css.includes('.hHd-Xa_logoRow > .hHd-Xa_toggle .hHd-Xa_panelIcon{display:inline-flex!important;width:16px!important;height:16px!important') &&
      css.includes('.hHd-Xa_newSession .hHd-Xa_newSessionContent{display:inline-flex!important;align-items:center!important;justify-content:center!important;height:100%!important'),
    'Must keep 16x16 SVG icon sizing and vertically centred content for .hHd-Xa_newSession and .hHd-Xa_toggle; the old merged 36px logo/new-session row hack was removed to restore upstream row geometry',
  );
  assert.ok(
    css.includes('.wSkVaW_body{container-type:inline-size}') &&
      css.includes('.wSkVaW_body .wSkVaW_scrollBody,.wSkVaW_body .wSkVaW_widthHandle{--dsh-chat-content-width:var(--dsh-chat-user-width,clamp(680px,64cqi,920px))') &&
      css.includes('@container (max-width: 560px){.uV2eYG_row .uV2eYG_trailing{--dsh-composer-model-text-display:none;--dsh-composer-model-icon-display:block}}') &&
      css.includes('.pI_x6G_frame[data-animating] .uV2eYG_row{flex-wrap:nowrap}') &&
      css.includes('.hHd-Xa_root{transition:width var(--ds-transition-duration-slow,0.3s)'),
    'Must use synchronous CSS container queries (64cqi and <=560px compact toolbar) so toggling sidebars shrinks/expands the center conversation without ResizeObserver bounce or 2-line wrap jump',
  );
  assert.ok(
    runtimeCode.includes('document.body.setAttribute("data-dsh-theme-id", themeId)'),
    'Runtime must still sync the active theme id to document.body',
  );
  assert.ok(
    !runtimeCode.includes('dsh-corner-pull-toggle') && !runtimeCode.includes('__dshCommitPreset1Submode') && !runtimeCode.includes('高级灰'),
    'Runtime code must not contain preset-1 (高级灰) corner widget or submode logic',
  );
  assert.ok(
    css.includes(`body[data-dsh-theme-id="${PRESET3_ID}"]{`) &&
      css.includes(`:not([data-dsh-theme-id="${PRESET3_ID}"])`),
    'Shared CSS must ship the preset-3 ruleset and keep the stock light/dark fallbacks from overriding it',
  );
  assert.ok(
    runtimeCode.includes('label.includes("液态玻璃") || label.includes("Liquid Glass")') &&
      runtimeCode.includes('液态玻璃'),
    'Theme-cube tooltip must describe the preset-3 液态玻璃 theme',
  );
  assert.ok(
    css.includes(`body[data-dsh-theme-id="${PRESET4_ID}"]{`) &&
      css.includes(`:not([data-dsh-theme-id="${PRESET4_ID}"])`),
    'Shared CSS must ship the preset-4 ruleset and keep the stock light/dark fallbacks from overriding it',
  );
  assert.ok(
    runtimeCode.includes('label.includes("青金石") || label.includes("Lapis Lazuli")') &&
      runtimeCode.includes(`themeId === "${PRESET4_ID}"`),
    'Theme-cube tooltip must describe the 青金石 theme and runtime must handle it',
  );
  assert.ok(
    runtimeCode.includes(`themeId === "${PRESET4_ID}"`) && runtimeCode.includes(`colorScheme = "light"`),
    'Runtime must keep 青金石 as a light theme with light native controls',
  );
});
