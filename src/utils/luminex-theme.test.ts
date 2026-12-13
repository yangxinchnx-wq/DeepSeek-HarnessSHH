import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PRESET2_ID,
  PRESET2_THEME_TOKENS,
  PRESET3_ID,
  PRESET3_THEME_TOKENS,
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

test('buildPreset3Css implements silver-white brushed metal + light sky blue accent (light only, no orange)', () => {
  const css = buildPreset3Css();
  assert.ok(css.includes(`body[data-dsh-theme-id="${PRESET3_ID}"]`));
  assert.ok(
    css.includes('linear-gradient(135deg,#F5F7FA 0%,#F4F6F8 48%,#EEF1F5 100%)'),
    'Canvas must use the #F5F7FA → #F4F6F8 → #EEF1F5 cool silver gradient',
  );
  assert.ok(css.includes('linear-gradient(180deg,#FFFFFF 0%,#F5F7FA 46%,#E8ECF1 100%)'), 'Metal surfaces need a specular #FFFFFF top highlight');
  assert.ok(css.includes('rgba(197,204,214,0.78)'), 'Metal edges must use the #C5CCD6 silver tone');
  assert.ok(css.includes('rgba(154,163,176,'), 'Shadows must use the cool neutral gray #9AA3B0');
  assert.ok(css.includes('#7EC8E8') && css.includes('#A8D8F0') && css.includes('#5BB8E0'), 'Sky blue accent trio must be present');
  assert.ok(css.includes('#2A6FA8'), 'Deep blue must back accent text on pale-blue chips');
  assert.ok(!/#FF6A2B|255,\s*106,\s*43/.test(css), 'Preset 3 must not leak the preset-2 warm orange');
  assert.ok(!css.includes('backdrop-filter:blur'), 'Preset 3 must avoid backdrop-filter to keep painting cheap');
  assert.equal(PRESET3_THEME_TOKENS['--dsw-alias-label-primary'], '#1A2332');
  assert.equal(PRESET3_THEME_TOKENS['--dsw-alias-label-secondary'], '#6B7280');
  assert.equal(PRESET3_THEME_TOKENS['--dsw-alias-state-business-primary'], '#7EC8E8');
  assert.ok(
    (css.match(/\{/g) ?? []).length === (css.match(/\}/g) ?? []).length,
    'Preset 3 CSS must have balanced braces',
  );
});

test('buildPreset4Css implements Lapis Lazuli deep-sea blue gradient (light only, four swatch stops, no orange)', () => {
  const css = buildPreset4Css();
  assert.ok(css.includes(`body[data-dsh-theme-id="${PRESET4_ID}"]`));
  assert.ok(
    css.includes('linear-gradient(135deg,#EFF3F7 0%,#E4E8E4 48%,#D7DFE7 100%)'),
    'Canvas must flow from the #E4E8E4 pale-mist swatch stop',
  );
  assert.ok(
    css.includes('#19213D') && css.includes('#3E6D8C') && css.includes('#87ADE4') && css.includes('#E4E8E4'),
    'All four swatch-card stops (deep navy, steel blue, bright azure, pale mist) must be present',
  );
  assert.ok(css.includes('linear-gradient(135deg,#87ADE4 0%,#3E6D8C 100%)'), 'Primary send button must use the azure→steel brand gradient');
  assert.ok(css.includes('rgba(62,109,140,0.34)'), 'Steel-blue hairline edges must be present');
  assert.ok(!/#FF6A2B|255,\s*106,\s*43/.test(css), 'Preset 4 must not leak the preset-2 warm orange');
  assert.ok(!css.includes('backdrop-filter:blur'), 'Preset 4 must avoid backdrop-filter to keep painting cheap');
  assert.equal(PRESET4_THEME_TOKENS['--dsw-alias-label-primary'], '#19213D');
  assert.equal(PRESET4_THEME_TOKENS['--dsw-alias-label-secondary'], '#3E6D8C');
  assert.equal(PRESET4_THEME_TOKENS['--dsw-alias-state-business-primary'], '#87ADE4');
  assert.equal(PRESET4_THEME_TOKENS['--dsw-alias-bg-base'], '#E4E8E4');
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
    runtimeCode.includes('label.includes("预设 3") || label.includes("Preset 3")'),
    'Theme-cube tooltip must describe the preset-3 silver/sky-blue theme',
  );
  assert.ok(
    css.includes(`body[data-dsh-theme-id="${PRESET4_ID}"]{`) &&
      css.includes(`:not([data-dsh-theme-id="${PRESET4_ID}"])`),
    'Shared CSS must ship the preset-4 ruleset and keep the stock light/dark fallbacks from overriding it',
  );
  assert.ok(
    runtimeCode.includes('label.includes("预设 4") || label.includes("Preset 4")') &&
      runtimeCode.includes(`themeId === "${PRESET4_ID}"`),
    'Theme-cube tooltip must describe preset-4 and runtime must force light color scheme for it',
  );
});
