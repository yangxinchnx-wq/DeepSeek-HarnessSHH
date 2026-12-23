import test from 'node:test';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import {
  PRESET2_ID,
  PRESET2_THEME_TOKENS,
  PRESET3_ID,
  PRESET3_SURFACE_TOKENS,
  PRESET3_THEME_TOKENS,
  PRESET4_ID,
  PRESET4_SURFACE_TOKENS,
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

test('buildPreset3Css implements rebuilt 浅灰 (Light Gray): architectural monochrome surfaces, crisp 1px borders, zero layout hacks, zero blur, and default typography', () => {
  const css = buildPreset3Css();
  assert.ok(css.includes(`body[data-dsh-theme-id="${PRESET3_ID}"]`));

  // Clean cool neutral gray monochrome palette with charcoal #2E3035 primary CTA.
  assert.ok(
    css.includes('#E5E7EB') &&
      css.includes('#ECEEF2') &&
      css.includes('#F7F8FA') &&
      css.includes('#F1F3F6') &&
      css.includes('#FFFFFF') &&
      css.includes('#EFF1F5') &&
      css.includes('#E3E6EC') &&
      css.includes('#CDD2DA') &&
      css.includes('#181A1F') &&
      css.includes('#525760') &&
      css.includes('#2E3035'),
    'Rebuilt architectural grayscale palette and #2E3035 CTA must be present',
  );
  assert.ok(!css.includes('#4F46E5'), 'Chromatic indigo accent must not exist');
  assert.ok(!/#FF6A2B|255,\s*106,\s*43/.test(css), 'Preset 3 must not leak Preset 2 warm orange');
  assert.ok(
    !css.includes('#D4D7DD') &&
      !css.includes('#CACED5') &&
      !css.includes('#DCDFE5') &&
      !css.includes('dsh_preset3_glass_icon'),
    'All legacy Preset 3 palette values and glass icon classes must be deleted',
  );

  // Full token coverage without font overrides.
  assert.ok(
    Object.keys(PRESET3_THEME_TOKENS).length > 80,
    'Preset 3 must override the full light token map cleanly',
  );
  assert.equal(PRESET3_SURFACE_TOKENS['--canvas-bg'], '#E5E7EB');
  assert.equal(PRESET3_THEME_TOKENS['--dsw-alias-bg-base'], '#E5E7EB');
  assert.equal(PRESET3_THEME_TOKENS['--dsw-alias-label-primary'], '#181A1F');
  assert.equal(PRESET3_THEME_TOKENS['--dsw-alias-button-primary-fill'], '#2E3035');
  assert.ok(
    Object.keys(PRESET3_THEME_TOKENS).every((key) => !key.includes('font')),
    'Preset 3 token map must not override font tokens',
  );

  // 100% native default typography in CSS.
  assert.ok(
    !/font-family|font-weight|font-size|line-height|letter-spacing/.test(css),
    'Preset 3 CSS must not override any typography properties',
  );

  // Zero backdrop blur and zero negative-margin / titlebar coordinate fights against glue.js.
  assert.ok(
    css.includes('backdrop-filter:none!important') &&
      !/backdrop-filter:blur\(/.test(css) &&
      !/\.pI_x6G_sidebarCol\{[^}]*backdrop-filter/.test(css),
    'Preset 3 must disable frosted backdrop blur cleanly',
  );
  assert.ok(
    !css.includes('margin-top:-56px') &&
      !css.includes('top:-4px') &&
      !css.includes('top:5px') &&
      !css.includes('+ 24px') &&
      !css.includes(':has(.YDXeBa_sessionRow:hover)'),
    'Preset 3 must respect glue.js native bar geometry with zero negative-margin or hover-dimming hacks',
  );

  // Crisp 1px borders, section dividers, framed tabs, and recessed input wells.
  assert.ok(
    css.includes('.pI_x6G_sidebarCol{background-color:#ECEEF2!important;background-image:none!important;border-right:1px solid #CDD2DA!important') &&
      css.includes('.hHd-Xa_panelList{border-top:1px solid #DCE0E6!important;border-bottom:1px solid #DCE0E6!important') &&
      css.includes('.hHd-Xa_footArea{border-top:1px solid #DCE0E6!important') &&
      css.includes('.wSkVaW_body{border-radius:14px!important;background-color:#F7F8FA!important') &&
      css.includes('.wSkVaW_header{background-color:#F1F3F6!important;background-image:none!important;-webkit-backdrop-filter:none!important;backdrop-filter:none!important;border-bottom:1px solid #DCE0E6!important}') &&
      css.includes('.wSkVaW_browserTab{height:30px!important;border-radius:8px!important;background-color:#E3E6EC!important') &&
      css.includes('.uV2eYG_scroll{background-color:#EFF1F5!important;border:1px solid #DCE0E6!important') &&
      css.includes('.uV2eYG_primary{border-radius:9px!important;background-color:#2E3035!important') &&
      css.includes('.hHd-Xa_panelRow[aria-current="page"]{background-color:#FFFFFF!important;background-image:none!important;border:0 none transparent!important;outline:0 none transparent!important;box-shadow:0 1px 4px rgba(17, 24, 39,0.06),0 1px 2px rgba(17, 24, 39,0.04)!important'),
    'Every zone must have crisp monochrome boundaries and framed idle/active surfaces while selected sidebar nav rows remain borderless',
  );

  // Solid tooltip + reduced motion + zero raw hex in builder + balanced braces.
  const tipRule = css.slice(css.indexOf('#dsh-themed-tooltip-card,body[data-dsh-theme-id'));
  assert.ok(
    tipRule.length > 0 && !tipRule.slice(0, tipRule.indexOf('}')).includes('backdrop-filter'),
    'Hover explanation card must remain solid',
  );
  assert.ok(css.includes('@media (prefers-reduced-motion:reduce)'), 'Must respect reduced motion');

  const source = readFileSync(new URL('./luminex-theme.ts', import.meta.url), 'utf8');
  const regionStart = source.indexOf('export function buildPreset3Css');
  const region = source.slice(regionStart, source.indexOf("].join('');", regionStart));
  assert.ok(
    !/#[0-9a-fA-F]{3,8}\b/.test(region),
    'buildPreset3Css must not carry raw hex — colours come from design-tokens.ts',
  );
  assert.ok(
    (css.match(/\{/g) ?? []).length === (css.match(/\}/g) ?? []).length,
    'Preset 3 CSS must have balanced braces',
  );
});

test('buildPreset4Css implements Light Gray black-white-gray triad on Stock Default shapes & edge-to-edge layout over #F8F8F8 stage, top bar, and sidebar with crisp white bevels, deeper relief shadows, charcoal CTAs, zero gradients, and default typography', () => {
  const css = buildPreset4Css();
  assert.ok(css.includes(`body[data-dsh-theme-id="${PRESET4_ID}"]`));

  // Pure black, white, and light gray only (zero blue/warm tint) + charcoal #181818 on primary CTAs.
  assert.ok(
    css.includes('#F8F8F8') &&
      css.includes('#EFEFEF') &&
      css.includes('#DEDEDE') &&
      css.includes('#EEEEEE') &&
      css.includes('#FFFFFF') &&
      css.includes('#F7F7F7') &&
      css.includes('#E4E4E4') &&
      css.includes('#DDDDDD') &&
      css.includes('#E0E0E0') &&
      css.includes('#E6E6E6') &&
      css.includes('#C6C6C6') &&
      css.includes('#A6A6A6') &&
      css.includes('#333333') &&
      css.includes('#262626') &&
      css.includes('#303030') &&
      css.includes('#666666') &&
      css.includes('#181818') &&
      css.includes('#0A0A0A') &&
      css.includes('#000000'),
    'Monochrome black-white-light-gray triad and charcoal CTA tones must be present',
  );
  assert.ok(
    !css.includes('#4176E6') &&
      !css.includes('#F5F7FA') &&
      !css.includes('#EDF3FE') &&
      !css.includes('#FAFAFA'),
    'Preset 4 must have zero blue/cool-slate tints or near-white #FAFAFA leakage',
  );
  assert.ok(!/#FF6A2B|255,\s*106,\s*43/.test(css), 'Preset 4 must not leak Preset 2 warm orange');
  assert.ok(
    !/radial-gradient/.test(css) &&
      css.includes('linear-gradient(135deg,#F8F8F8 30%,#EFEFEF 66%,#DEDEDE 100%)'),
    'Preset 4 stage must use subtle bottom-right monochrome linear gradient without radial glows',
  );

  // Full-bleed edge-to-edge layout matching Stock Default with #F8F8F8 -> #DEDEDE stage, #F8F8F8 top bar & sidebar.
  assert.ok(
    css.includes('.pI_x6G_centerCol{background-color:#F8F8F8!important;background-image:linear-gradient(135deg,#F8F8F8 30%,#EFEFEF 66%,#DEDEDE 100%)!important;padding:0!important}') &&
      css.includes('.wSkVaW_body{border-radius:0!important;background-color:#F8F8F8!important;background-image:linear-gradient(135deg,#F8F8F8 30%,#EFEFEF 66%,#DEDEDE 100%)!important;-webkit-backdrop-filter:none!important;backdrop-filter:none!important;border:none!important;box-shadow:none!important}') &&
      css.includes('.pI_x6G_sidebarCol{background-color:#F8F8F8!important;background-image:none!important;border-right:1px solid #E0E0E0!important') &&
      css.includes('[data-dsh-harness-tabs-anchor="1"]{background-color:#F8F8F8!important') &&
      !css.includes('padding:16px!important') &&
      !css.includes('.hHd-Xa_panelList') &&
      !css.includes('.hHd-Xa_footArea'),
    'Preset 4 must use authentic Stock Default full-bleed edge-to-edge layout with bottom-right stage gradient and #F8F8F8 top bar/sidebar',
  );

  // Authentic Stock Default component shapes + crisp white top-edge bevels + deeper relief shadows + debossed wells.
  assert.ok(
    css.includes('inset 0 1.5px 0 rgba(255, 255, 255,0.98),inset 1px 0 0 rgba(255, 255, 255,0.72),0 8px 20px rgba(0, 0, 0,0.10),0 2px 5px rgba(0, 0, 0,0.07)') &&
      css.includes('inset 0 2px 0 rgba(255, 255, 255,1),inset 1px 0 0 rgba(255, 255, 255,0.85),0 18px 42px rgba(0, 0, 0,0.18),0 8px 18px rgba(0, 0, 0,0.12),0 2px 6px rgba(0, 0, 0,0.08)') &&
      css.includes('inset 0 1.5px 0 rgba(255, 255, 255,0.98),0 2px 6px rgba(0, 0, 0,0.09),0 1px 2px rgba(0, 0, 0,0.06)') &&
      css.includes('inset 0 1px 0 rgba(255, 255, 255,0.75),0 6px 16px rgba(0, 0, 0,0.12),0 2px 4px rgba(0, 0, 0,0.08)') &&
      css.includes('inset 0 2px 4px rgba(0, 0, 0,0.08),inset 0 -1px 0 rgba(255, 255, 255,0.88)') &&
      css.includes('inset 0 1px 0 rgba(255, 255, 255,0.24),0 3px 8px rgba(0, 0, 0,0.24),0 1px 2px rgba(0, 0, 0,0.18)') &&
      css.includes('.ve6bba_bubble,body[data-dsh-theme-id="preset-4"] .oRe1gG_bubble{background-color:#E4E4E4!important;background-image:none!important;border:1px solid #C6C6C6!important;box-shadow:inset 0 1.5px 0 rgba(255, 255, 255,0.98),0 2px 6px rgba(0, 0, 0,0.09),0 1px 2px rgba(0, 0, 0,0.06)!important;color:#262626!important}') &&
      css.includes('.uV2eYG_card{border-radius:28px!important;background-color:#FFFFFF!important;background-image:none!important') &&
      css.includes('.uV2eYG_scroll{background:transparent!important;background-image:none!important;border:none!important;box-shadow:none!important;border-radius:0!important;padding:0!important}') &&
      css.includes('.uV2eYG_add{border-radius:9999px!important;background-color:#FFFFFF!important;background-image:none!important') &&
      css.includes('.uV2eYG_primary{border-radius:9999px!important;background-color:#181818!important') &&
      css.includes('.wSkVaW_browserTabsBar{height:48px!important;padding:7px 6px!important;box-sizing:border-box!important}') &&
      css.includes('.wSkVaW_browserTab{height:34px!important;border-radius:9999px!important;background-color:transparent!important;background-image:none!important;border:1px solid #E6E6E6!important') &&
      css.includes('.wSkVaW_browserTabActive{height:34px!important;border-radius:9999px!important;background-color:#FFFFFF!important;background-image:none!important;border:1px solid #C6C6C6!important') &&
      css.includes('.hHd-Xa_newSession,body[data-dsh-theme-id="preset-4"] .hHd-Xa_logoRow > .hHd-Xa_toggle{border-radius:9999px!important') &&
      css.includes('.hHd-Xa_panelRow{border-radius:12px!important;border:0 none transparent!important;outline:0 none transparent!important;box-shadow:none!important') &&
      css.includes('.hHd-Xa_panelRow[aria-current="page"]{background-color:#FFFFFF!important;background-image:none!important;border:0 none transparent!important;outline:0 none transparent!important;box-shadow:0 1px 4px rgba(0, 0, 0,0.06),0 1px 2px rgba(0, 0, 0,0.04)!important') &&
      !css.includes('inset 0 0 0 1px #C6C6C6') &&
      !css.includes('inset 0 0 0 1px #333333') &&
      css.includes('.pI_x6G_sidebarCol :is(a,button,input,textarea,select,[role="button"],[role="treeitem"]):is(:focus,:focus-visible,:focus-within){outline:0 none transparent!important;outline-offset:0!important}') &&
      css.includes('.YDXeBa_sessionRow{border-radius:9999px!important;border:1px solid transparent!important') &&
      css.includes('.YDXeBa_sessionRow.YDXeBa_selected{border-radius:9999px!important;background-color:#FFFFFF!important;background-image:none!important;border:1px solid #C6C6C6!important') &&
      css.includes('._8HJdBW_themeCube{border-radius:20px!important'),
    'Components must keep Stock Default shapes with crisp white top bevels, deeper shadows, debossed wells, gray bubbles, soft gray active borders on sessions, borderless white selected nav cards, and zero black focus outlines in sidebar',
  );

  // Full token coverage without font overrides.
  assert.ok(
    Object.keys(PRESET4_THEME_TOKENS).length > 80,
    'Preset 4 must override the full light token map cleanly',
  );
  assert.equal(PRESET4_SURFACE_TOKENS['--def-canvas'], '#F8F8F8');
  assert.equal(PRESET4_SURFACE_TOKENS['--def-chrome'], '#F8F8F8');
  assert.equal(PRESET4_SURFACE_TOKENS['--def-tab-border-idle'], '#E6E6E6');
  assert.equal(PRESET4_THEME_TOKENS['--dsw-alias-bg-base'], '#F8F8F8');
  assert.equal(PRESET4_THEME_TOKENS['--dsw-specific-sidebar-fill'], '#F8F8F8');
  assert.equal(PRESET4_THEME_TOKENS['--dsw-specific-input-major'], '#FFFFFF');
  assert.equal(PRESET4_THEME_TOKENS['--dsw-specific-bubble'], '#E4E4E4');
  assert.equal(PRESET4_THEME_TOKENS['--dsw-alias-label-primary'], '#262626');
  assert.equal(PRESET4_THEME_TOKENS['--dsw-alias-button-primary-fill'], '#181818');
  assert.equal(PRESET4_THEME_TOKENS['--dsw-alias-appearance-selected-border'], '#333333');
  assert.ok(
    Object.keys(PRESET4_THEME_TOKENS).every((key) => !key.includes('font')),
    'Preset 4 token map must not override font tokens',
  );

  // 100% native default typography in CSS.
  assert.ok(
    !/font-family|font-weight|font-size|line-height|letter-spacing/.test(css),
    'Preset 4 CSS must not override any typography properties',
  );

  // Zero backdrop blur and zero negative-margin fights against glue.js.
  assert.ok(
    css.includes('backdrop-filter:none!important') &&
      !/backdrop-filter:blur\(/.test(css) &&
      !/\.pI_x6G_sidebarCol\{[^}]*backdrop-filter/.test(css),
    'Preset 4 must disable frosted backdrop blur cleanly',
  );
  assert.ok(
    !css.includes('margin-top:-56px') &&
      !css.includes('top:-4px') &&
      !css.includes('top:5px'),
    'Preset 4 must respect glue.js native bar geometry without negative-margin overrides',
  );

  // Cube icon, reduced motion, zero raw hex in builder, and balanced braces.
  assert.ok(css.includes('.dsh_preset4_cube_icon{'), 'Must style Preset 4 theme cube icon');
  assert.ok(css.includes('@media (prefers-reduced-motion:reduce)'), 'Must respect reduced motion');

  const source = readFileSync(new URL('./luminex-theme.ts', import.meta.url), 'utf8');
  const regionStart = source.indexOf('export function buildPreset4Css');
  const region = source.slice(regionStart, source.indexOf("].join('');", regionStart));
  assert.ok(
    !/#[0-9a-fA-F]{3,8}\b/.test(region),
    'buildPreset4Css must not carry raw hex — colours come from design-tokens.ts',
  );
  assert.ok(
    (css.match(/\{/g) ?? []).length === (css.match(/\}/g) ?? []).length,
    'Preset 4 CSS must have balanced braces',
  );
});

test('buildLuminexPresetCss includes universal theme-switching, menu icon visibility, and interactive transition animations across all themes', () => {
  const css = buildLuminexPresetCss();
  assert.ok(
    css.includes('.YDXeBa_sessionRow,.YDXeBa_projectRow,.YDXeBa_searchResultRow{outline:none!important}'),
    'Tree rows must suppress the UA focus outline for every theme, including stock light/dark without a theme-id',
  );
  assert.ok(
    css.includes('html[data-input-modality="keyboard"] .YDXeBa_sessionRow:focus-visible') &&
      css.includes('outline:2px solid var(--dsw-focus-ring-color'),
    'Tree rows keep a themed (non-black) focus ring only for explicit keyboard navigation',
  );
  assert.ok(
    css.includes('html body nav.hHd-Xa_panelList .hHd-Xa_panelRow[aria-current="page"]') &&
      css.includes('background-color:#FFFFFF!important;background-image:none!important;border:0 none transparent!important;border-width:0!important;border-color:transparent!important;outline:0 none transparent!important') &&
      css.includes('box-shadow:0 1px 4px rgba(0,0,0,0.06),0 1px 2px rgba(0,0,0,0.04)!important;color:#181A1F!important'),
    'All themes must strip sidebar nav outlines/borders and render selected nav buttons as a borderless pure-white card with ultra-light drop shadow',
  );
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
  assert.ok(
    !css.includes('preset-5') && !css.includes('Preset5') && !css.includes('dsh_preset5'),
    'Shared theme CSS must stay free of the retired preset-5 rules',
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
    css.includes(`body[data-dsh-theme-id="${PRESET4_ID}"]{`) &&
      css.includes(`:not([data-dsh-theme-id="${PRESET4_ID}"])`),
    'Shared CSS must ship the preset-4 ruleset and keep the stock light/dark fallbacks from overriding it',
  );
  assert.ok(
    runtimeCode.includes('label.includes("极简灰") || label.includes("Minimal Gray")') &&
      runtimeCode.includes('极简灰'),
    'Theme-cube tooltip must describe the preset-3 极简灰 theme',
  );
  assert.ok(
    runtimeCode.includes('label.includes("浅灰") || label.includes("Light Gray")') &&
      runtimeCode.includes('浅灰') &&
      runtimeCode.includes('themeId === "preset-4"'),
    'Theme-cube tooltip and light-scheme sync must cover preset-4 浅灰',
  );
});

