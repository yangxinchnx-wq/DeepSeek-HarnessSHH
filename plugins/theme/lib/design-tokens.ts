/**
 * Design tokens — the single place where raw colour values live.
 *
 * Everything else in the theme layer reads these maps instead of repeating
 * hex values: the CSS builders reference the tokens, so a palette change
 * lands in one place and the token audit (design-kit/scripts/check-tokens.sh)
 * recognises this file as a token source.
 *
 * Source of truth: the Aurora palette in
 * C:/Users/zh180/Desktop/设计/design-agent-kit/design-kit/DESIGN.md
 */
/**
 * Preset 2: Soft Neumorphism + Frosted Acrylic (Light Mode Only) Theme Tokens.
 * - Canvas: #E4E4E6 -> #EAEAEF (135deg)
 * - Main Surface: #EFEFF2 with frosted acrylic translucency
 * - Recessed Well: #DCDCE0 with engraved inner shadows
 * - Subsurface Warm Glow: #FF6A2B (blur 12px, opacity 0.65)
 * - Typography: Primary #2B2D38, Secondary #6E7180, Caption #9E9FA8
 */
export const PRESET2_THEME_TOKENS: Readonly<Record<string, string>> = Object.freeze({
  '--dsw-alias-bg-base': '#E4E4E6',
  '--dsw-alias-bg-layer-1': '#EFEFF2',
  '--dsw-alias-bg-layer-2': '#F5F5F8',
  '--dsw-alias-bg-layer-3': '#DCDCE0',
  '--dsw-alias-bg-module-platform': '#EFEFF2',
  '--dsw-alias-bg-overlay': 'rgba(239, 239, 242, 0.88)',
  '--dsw-alias-border-l1': 'rgba(255, 255, 255, 0.65)',
  '--dsw-alias-border-l2': 'rgba(0, 0, 0, 0.06)',
  '--dsw-alias-border-l3': 'rgba(0, 0, 0, 0.08)',
  '--dsw-alias-border-l4': 'rgba(0, 0, 0, 0.10)',
  '--dsw-alias-label-primary': '#2B2D38',
  '--dsw-alias-label-secondary': '#6E7180',
  '--dsw-alias-label-tertiary': '#9E9FA8',
  '--dsw-alias-label-caption': '#9E9FA8',
  '--dsw-alias-button-floating-fill': 'rgba(239, 239, 242, 0.85)',
  '--dsw-alias-button-floating-hover': 'rgba(255, 255, 255, 0.92)',
  '--dsw-alias-button-elevated-fill': 'rgba(239, 239, 242, 0.88)',
  '--dsw-alias-state-business-primary': '#FF6A2B',
  '--dsw-alias-state-business-tertiary': 'rgba(255, 106, 43, 0.16)',
  '--dsw-alias-interactive-bg-hover': 'rgba(255, 255, 255, 0.55)',
  '--dsw-alias-interactive-bg-active': 'rgba(255, 106, 43, 0.14)',
  '--dsw-specific-sidebar-fill': 'rgba(228, 228, 230, 0.75)',
  '--dsw-specific-sidebar-nav-item-active': 'rgba(239, 239, 242, 0.92)',
  '--dsw-specific-sidebar-nav-item-active-accent': '#FF6A2B',
  '--dsw-specific-input-major': '#DCDCE0',
  '--dsw-specific-selector': 'rgba(239, 239, 242, 0.85)',
  '--dsw-specific-bubble': 'rgba(239, 239, 242, 0.90)',
  '--dsw-specific-bubble-highlight': '#FFFFFF',
  '--dsw-menu-surface-fill': 'rgba(239, 239, 242, 0.96)',
  '--dsw-specific-menu': 'rgba(239, 239, 242, 0.96)',
  '--dsw-alias-menu-icon': '#2B2D38',
  '--dsw-alias-label-primary-dimmed': '#4A4D5E',
  '--dsw-alias-label-dimmed': '#6E7180',
});

/**
 * Preset 3: 浅灰 (Light Gray) — Clean Architectural Monochrome Workspace.
 *
 * Designed from scratch with cool neutral grays, subtle single-elevation depth,
 * crisp 1px structural borders, zero backdrop blur, and 100% default typography:
 * - Outer frame / canvas : #E5E7EB  (matte fog gray, zero glare)
 * - Chrome (sidebar/tabs): #ECEEF2  (cool architectural gray)
 * - Main stage sheet     : #F7F8FA  (soft matte paper-white; header #F1F3F6)
 * - Raised cards & active: #FFFFFF  (composer, menus, active tab/row)
 * - Recessed input wells : #EFF1F5  (idle tab slots #E3E6EC)
 * - Ink hierarchy        : #181A1F primary, #525760 secondary, #787E88 tertiary
 * - Action primary CTA   : #2E3035  (hover #1B1D21, press #111317, ink #FFFFFF)
 */
export const PRESET3_SURFACE_TOKENS: Readonly<Record<string, string>> = Object.freeze({
  '--canvas-bg': '#E5E7EB',
  '--chrome-bg': '#ECEEF2',
  '--chrome-hover': '#E2E5EA',
  '--stage-bg': '#F7F8FA',
  '--header-bg': '#F1F3F6',
  '--card-bg': '#FFFFFF',
  '--tab-idle-bg': '#E3E6EC',
  '--well-bg': '#EFF1F5',
  '--line-subtle': '#DCE0E6',
  '--line-border': '#CDD2DA',
  '--line-strong': '#B7BDC8',
  '--ink-primary': '#181A1F',
  '--ink-secondary': '#525760',
  '--ink-tertiary': '#787E88',
  '--cta-fill': '#2E3035',
  '--cta-hover': '#1B1D21',
  '--cta-press': '#111317',
  '--cta-ink': '#FFFFFF',
  '--shadow-slate': '#111827',
});

export const PRESET3_THEME_TOKENS: Readonly<Record<string, string>> = Object.freeze({
  // Surfaces — opaque neutral matte tiers
  '--dsw-alias-bg-base': '#E5E7EB',
  '--dsw-alias-bg-layer-1': '#FFFFFF',
  '--dsw-alias-bg-layer-2': '#ECEEF2',
  '--dsw-alias-bg-layer-3': '#E3E6EC',
  '--dsw-alias-bg-module-platform': '#EFF1F5',
  '--dsw-alias-bg-overlay': '#FFFFFF',
  '--dsw-alias-bg-multi-select': '#E3E6EC',
  '--dsw-alias-bg-skeleton': 'rgba(17, 24, 39, 0.07)',
  '--dsw-alias-bg-document-preview': '#EFF1F5',
  '--dsw-alias-bg-document-selection': 'rgba(17, 24, 39, 0.14)',
  '--dsw-alias-bg-presentation-stage': '#181A1F',
  '--dsw-alias-bg-mask-1': 'rgba(17, 24, 39, 0.24)',
  '--dsw-alias-bg-mask-2': 'rgba(17, 24, 39, 0.12)',
  '--dsw-alias-bg-mask-3': 'rgba(17, 24, 39, 0.48)',
  '--dsw-alias-bg-mask-photo': 'rgba(17, 24, 39, 0.88)',
  '--dsw-alias-bg-mask-drop': 'rgba(236, 238, 242, 0.90)',

  // Hairlines — crisp neutral component dividers
  '--dsw-alias-border-l1': '#DCE0E6',
  '--dsw-alias-border-l2': '#CDD2DA',
  '--dsw-alias-border-l2-darkmode-thin': '#D5D9E0',
  '--dsw-alias-border-l3': '#CDD2DA',
  '--dsw-alias-border-l4': '#B7BDC8',
  '--dsw-alias-border-selected': '#2E3035',
  '--dsw-alias-border-inverted': 'rgba(0, 0, 0, 0)',
  '--dsw-alias-border-inverted2': 'rgba(0, 0, 0, 0)',

  // Brand & buttons — pure charcoal monochrome
  '--dsw-alias-brand-primary': '#2E3035',
  '--dsw-alias-brand-primary-new-colorprimary-new-color': '#2E3035',
  '--dsw-alias-brand-primary-invert': '#FFFFFF',
  '--dsw-alias-brand-text': '#181A1F',
  '--dsw-alias-button-primary-fill': '#2E3035',
  '--dsw-alias-button-primary-hover': '#1B1D21',
  '--dsw-alias-button-primary-dimmed': 'rgba(17, 24, 39, 0.08)',
  '--dsw-alias-button-info-fill': '#2E3035',
  '--dsw-alias-button-info-hover': '#1B1D21',
  '--dsw-alias-button-contrast-fill': '#181A1F',
  '--dsw-alias-button-elevated-fill': '#FFFFFF',
  '--dsw-alias-button-floating-fill': '#FFFFFF',
  '--dsw-alias-button-floating-hover': '#FFFFFF',
  '--dsw-alias-button-ghost-active-border': '#B7BDC8',
  '--dsw-alias-button-ghost-active-fill': '#FFFFFF',
  '--dsw-alias-button-ghost-active-hover': '#FFFFFF',
  '--dsw-alias-button-tool-bar-fill-invisible': 'rgba(24, 26, 31, 0.42)',
  '--dsw-alias-button-tool-bar-fill': 'rgba(24, 26, 31, 0.56)',
  '--dsw-alias-button-tool-bar-hover': 'rgba(24, 26, 31, 0.78)',
  '--dsw-alias-appearance-selected-fill': '#FFFFFF',
  '--dsw-alias-appearance-selected-border': '#2E3035',

  // Cards, charts & illustrations
  '--dsw-alias-card-fill': '#FFFFFF',
  '--dsw-alias-card-fill-hover': '#FFFFFF',
  '--dsw-alias-card-tile-fill': '#F1F3F6',
  '--dsw-alias-chart-messages': '#2E3035',
  '--dsw-alias-chart-system': '#787E88',
  '--dsw-alias-chart-tools': '#181A1F',
  '--dsw-alias-illustration-background': '#EFF1F5',
  '--dsw-alias-illustration-backing': '#E5E7EB',
  '--dsw-alias-illustration-detail': '#CDD2DA',
  '--dsw-alias-illustration-surface': '#FFFFFF',
  '--dsw-alias-illustration-inset': '#EFF1F5',
  '--dsw-alias-illustration-shadow': '#D5D9E0',

  // Interactive states
  '--dsw-alias-interactive-bg-hover': '#E2E5EA',
  '--dsw-alias-interactive-bg-hover-accent': '#F1F3F6',
  '--dsw-alias-interactive-bg-hover-solid': '#E2E5EA',
  '--dsw-alias-interactive-bg-active': '#FFFFFF',

  // Typography colors only (zero custom font family or weight overrides)
  '--dsw-alias-label-primary': '#181A1F',
  '--dsw-alias-label-primary-dimmed': '#525760',
  '--dsw-alias-label-primary-bluish': '#181A1F',
  '--dsw-alias-label-primary-foreground': '#FFFFFF',
  '--dsw-alias-label-primary-inverted': '#FFFFFF',
  '--dsw-alias-label-secondary': '#525760',
  '--dsw-alias-label-tertiary': '#787E88',
  '--dsw-alias-label-caption': '#787E88',
  '--dsw-alias-label-dimmed': '#787E88',
  '--dsw-alias-label-on-color': '#FFFFFF',
  '--dsw-alias-label-document-preview': '#181A1F',
  '--dsw-alias-label-shimmer': 'rgba(24, 26, 31, 0.28)',
  '--dsw-alias-label-deep-diving': '#2E3035',
  '--dsw-alias-label-deep-diving-shimmer': 'rgba(24, 26, 31, 0.38)',
  '--dsw-alias-menu-icon': '#181A1F',
  '--dsw-alias-link': '#181A1F',

  // Markdown / code surfaces
  '--dsw-alias-markdown-code-block': '#EFF1F5',
  '--dsw-alias-markdown-code-block-banner': '#E5E7EB',
  '--dsw-alias-markdown-inline-code': '#EFF1F5',
  '--dsw-alias-markdown-code-segment-selected': '#FFFFFF',
  '--dsw-alias-markdown-code-segment-unselected': '#E5E7EB',
  '--dsw-alias-markdown-placeholder': '#E5E7EB',
  '--dsw-alias-markdown-tag': '#EFF1F5',
  '--dsw-alias-markdown-citation': '#EFF1F5',
  '--dsw-alias-turn-trigger-bg': '#EFF1F5',
  '--dsw-alias-turn-trigger-bg-hover': '#E3E6EC',

  // Scrollbars
  '--dsw-alias-scrollbar-bg-l1': 'rgba(17, 24, 39, 0.16)',
  '--dsw-alias-scrollbar-bg-l2': 'rgba(17, 24, 39, 0.16)',
  '--dsw-alias-scrollbar-hover-l1': 'rgba(17, 24, 39, 0.28)',
  '--dsw-alias-scrollbar-hover-l2': 'rgba(17, 24, 39, 0.28)',

  // States & focus ring
  '--dsw-alias-state-business-primary': '#2E3035',
  '--dsw-alias-state-business-tertiary': 'rgba(17, 24, 39, 0.08)',
  '--dsw-alias-state-done-primary': '#181A1F',
  '--dsw-alias-state-idle-primary': 'rgba(17, 24, 39, 0.28)',
  '--dsw-alias-switch-thumb': '#FFFFFF',
  '--dsw-alias-trajectory-accent': '#2E3035',
  '--dsw-focus-ring-color': 'rgba(46, 48, 53, 0.45)',

  // Toast / hovercard / tooltip
  '--dsw-alias-hovercard-bg': '#181A1F',
  '--dsw-alias-hovercard-label-primary': '#FFFFFF',
  '--dsw-alias-hovercard-label-secondary': 'rgba(255, 255, 255, 0.74)',
  '--dsw-alias-hovercard-label-tertiary': 'rgba(255, 255, 255, 0.62)',
  '--dsw-alias-hovercard-state-done': '#EDEDED',
  '--dsw-alias-toast-bg': '#181A1F',
  '--dsw-alias-toast-label': '#FFFFFF',
  '--dsw-alias-toast-action': '#EDEDED',
  '--dsw-alias-tooltip-bg': '#FFFFFF',
  '--dsw-alias-tooltip-key-bg': '#EFF1F5',
  '--dsw-alias-tooltip-label': '#181A1F',

  // Component specifics
  '--dsw-specific-sidebar-fill': '#ECEEF2',
  '--dsw-specific-sidebar-nav-item-active': '#FFFFFF',
  '--dsw-specific-sidebar-nav-item-active-accent': '#2E3035',
  '--dsw-specific-sidebar-glass-fill': '#ECEEF2',
  '--dsw-specific-sidebar-glass-hover': '#E2E5EA',
  '--dsw-specific-sidebar-glass-collapsed-fill': 'transparent',
  '--dsw-specific-sidebar-glass-collapsed-hover': '#FFFFFF',
  '--dsw-specific-sidebar-tint': '#ECEEF2',
  '--dsw-specific-sidebar-right-flash': '#2E3035',
  '--dsw-specific-bubble': '#FFFFFF',
  '--dsw-specific-bubble-highlight': '#FFFFFF',
  '--dsw-specific-file-upload-track': 'rgba(17, 24, 39, 0.16)',
  '--dsw-specific-guide-hero': '#EFF1F5',
  '--dsw-specific-input-major': '#EFF1F5',
  '--dsw-specific-login-input': '#FFFFFF',
  '--dsw-specific-selector': '#FFFFFF',
  '--dsw-specific-tip': '#FFFFFF',
  '--dsw-menu-surface-fill': '#FFFFFF',
  '--dsw-alias-menu-group-header-fill': '#FFFFFF',
  '--dsw-specific-menu': '#FFFFFF',
});

/**
 * Preset 4: 浅灰 (Light Gray) — Stock Default Layout & Component Shapes + Embossed Monochrome Triad.
 *
 * Built strictly from DeepSeek's native stock light full-bleed layout and exact
 * component geometry, using a pure black-white-light-gray triad (0% color tint)
 * with unified #F8F8F8 soft-white/light-gray surfaces and crisp white top-bevel + shadow relief:
 * - Main stage, top bar & sidebar : #F8F8F8 (bright, airy off-white gray)
 * - Raised composer, buttons, tabs: #FFFFFF (crisp ceramic white with top catchlight)
 * - Soft gray bubbles/wells/hover : #E4E4E4 / #EEEEEE / #DDDDDD
 * - Hairlines & active border     : #E0E0E0 subtle, #E6E6E6 idle tab, #C6C6C6 border, #A6A6A6 strong, #333333 active
 * - Ink hierarchy                 : #262626 primary, #303030 body, #666666 secondary, #808080 muted
 * - Black primary CTA             : #181818 primary, #0A0A0A hover, #000000 press, #FFFFFF ink
 */
export const PRESET4_SURFACE_TOKENS: Readonly<Record<string, string>> = Object.freeze({
  '--def-canvas': '#F8F8F8',
  '--def-chrome': '#F8F8F8',
  '--def-chrome-hover': '#EEEEEE',
  '--def-stage': '#F8F8F8',
  '--def-stage-mid': '#EFEFEF',
  '--def-stage-corner': '#DEDEDE',
  '--def-card': '#FFFFFF',
  '--def-card-hover': '#F7F7F7',
  '--def-well': '#E4E4E4',
  '--def-slot': '#DDDDDD',
  '--def-border-subtle': '#E0E0E0',
  '--def-tab-border-idle': '#E6E6E6',
  '--def-border': '#C6C6C6',
  '--def-border-strong': '#A6A6A6',
  '--def-border-active': '#333333',
  '--def-ink-primary': '#262626',
  '--def-ink-body': '#303030',
  '--def-ink-secondary': '#666666',
  '--def-ink-muted': '#808080',
  '--def-accent': '#181818',
  '--def-accent-hover': '#0A0A0A',
  '--def-accent-press': '#000000',
  '--def-accent-ink': '#FFFFFF',
  '--def-highlight-rgb': '255, 255, 255',
  '--def-shadow-rgb': '0, 0, 0',
});

export const PRESET4_THEME_TOKENS: Readonly<Record<string, string>> = Object.freeze({
  // Surfaces — unified #F8F8F8 stage, top bar & sidebar + #FFFFFF raised surfaces
  '--dsw-alias-bg-base': '#F8F8F8',
  '--dsw-alias-bg-layer-1': '#FFFFFF',
  '--dsw-alias-bg-layer-2': '#F8F8F8',
  '--dsw-alias-bg-layer-3': '#E4E4E4',
  '--dsw-alias-bg-module-platform': '#E4E4E4',
  '--dsw-alias-bg-overlay': '#FFFFFF',
  '--dsw-alias-bg-multi-select': '#E4E4E4',
  '--dsw-alias-bg-skeleton': 'rgba(0, 0, 0, 0.06)',
  '--dsw-alias-bg-document-preview': '#EEEEEE',
  '--dsw-alias-bg-document-selection': 'rgba(24, 24, 24, 0.14)',
  '--dsw-alias-bg-presentation-stage': '#111111',
  '--dsw-alias-bg-mask-1': 'rgba(0, 0, 0, 0.24)',
  '--dsw-alias-bg-mask-2': 'rgba(0, 0, 0, 0.12)',
  '--dsw-alias-bg-mask-3': 'rgba(0, 0, 0, 0.48)',
  '--dsw-alias-bg-mask-photo': 'rgba(0, 0, 0, 0.88)',
  '--dsw-alias-bg-mask-drop': 'rgba(248, 248, 248, 0.92)',

  // Crisp neutral monochrome structural borders
  '--dsw-alias-border-l1': '#E0E0E0',
  '--dsw-alias-border-l2': '#C6C6C6',
  '--dsw-alias-border-l2-darkmode-thin': '#D4D4D4',
  '--dsw-alias-border-l3': '#C6C6C6',
  '--dsw-alias-border-l4': '#A6A6A6',
  '--dsw-alias-border-selected': '#333333',
  '--dsw-alias-border-inverted': 'rgba(0, 0, 0, 0)',
  '--dsw-alias-border-inverted2': 'rgba(0, 0, 0, 0)',

  // Brand & buttons — pure black / charcoal #181818 for true monochrome triad
  '--dsw-alias-brand-primary': '#181818',
  '--dsw-alias-brand-primary-new-colorprimary-new-color': '#181818',
  '--dsw-alias-brand-primary-invert': '#FFFFFF',
  '--dsw-alias-brand-text': '#262626',
  '--dsw-alias-button-primary-fill': '#181818',
  '--dsw-alias-button-primary-hover': '#0A0A0A',
  '--dsw-alias-button-primary-dimmed': 'rgba(24, 24, 24, 0.12)',
  '--dsw-alias-button-info-fill': '#181818',
  '--dsw-alias-button-info-hover': '#0A0A0A',
  '--dsw-alias-button-contrast-fill': '#181818',
  '--dsw-alias-button-elevated-fill': '#FFFFFF',
  '--dsw-alias-button-floating-fill': '#FFFFFF',
  '--dsw-alias-button-floating-hover': '#F7F7F7',
  '--dsw-alias-button-ghost-active-border': '#333333',
  '--dsw-alias-button-ghost-active-fill': '#FFFFFF',
  '--dsw-alias-button-ghost-active-hover': '#F7F7F7',
  '--dsw-alias-button-tool-bar-fill-invisible': 'rgba(38, 38, 38, 0.38)',
  '--dsw-alias-button-tool-bar-fill': 'rgba(38, 38, 38, 0.54)',
  '--dsw-alias-button-tool-bar-hover': 'rgba(38, 38, 38, 0.76)',
  '--dsw-alias-appearance-selected-fill': '#FFFFFF',
  '--dsw-alias-appearance-selected-border': '#333333',

  // Cards, charts & illustrations — zero color tints
  '--dsw-alias-card-fill': '#FFFFFF',
  '--dsw-alias-card-fill-hover': '#F7F7F7',
  '--dsw-alias-card-tile-fill': '#E4E4E4',
  '--dsw-alias-chart-messages': '#181818',
  '--dsw-alias-chart-system': '#808080',
  '--dsw-alias-chart-tools': '#666666',
  '--dsw-alias-illustration-background': '#E4E4E4',
  '--dsw-alias-illustration-backing': '#C6C6C6',
  '--dsw-alias-illustration-detail': '#A6A6A6',
  '--dsw-alias-illustration-surface': '#FFFFFF',
  '--dsw-alias-illustration-inset': '#E4E4E4',
  '--dsw-alias-illustration-shadow': '#C6C6C6',

  // Interactive states — neutral monochrome surfaces
  '--dsw-alias-interactive-bg-hover': '#EEEEEE',
  '--dsw-alias-interactive-bg-hover-accent': '#F2F2F2',
  '--dsw-alias-interactive-bg-hover-solid': '#EEEEEE',
  '--dsw-alias-interactive-bg-active': '#FFFFFF',

  // Typography colors only (100% native default fonts)
  '--dsw-alias-label-primary': '#262626',
  '--dsw-alias-label-primary-dimmed': '#303030',
  '--dsw-alias-label-primary-bluish': '#262626',
  '--dsw-alias-label-primary-foreground': '#FFFFFF',
  '--dsw-alias-label-primary-inverted': '#FFFFFF',
  '--dsw-alias-label-secondary': '#666666',
  '--dsw-alias-label-tertiary': '#808080',
  '--dsw-alias-label-caption': '#808080',
  '--dsw-alias-label-dimmed': '#808080',
  '--dsw-alias-label-on-color': '#FFFFFF',
  '--dsw-alias-label-document-preview': '#262626',
  '--dsw-alias-label-shimmer': 'rgba(0, 0, 0, 0.24)',
  '--dsw-alias-label-deep-diving': '#303030',
  '--dsw-alias-label-deep-diving-shimmer': 'rgba(0, 0, 0, 0.32)',
  '--dsw-alias-menu-icon': '#333333',
  '--dsw-alias-link': '#181818',

  // Markdown / code surfaces
  '--dsw-alias-markdown-code-block': '#E4E4E4',
  '--dsw-alias-markdown-code-block-banner': '#DADADA',
  '--dsw-alias-markdown-inline-code': '#E4E4E4',
  '--dsw-alias-markdown-code-segment-selected': '#FFFFFF',
  '--dsw-alias-markdown-code-segment-unselected': '#DADADA',
  '--dsw-alias-markdown-placeholder': '#E4E4E4',
  '--dsw-alias-markdown-tag': '#DDDDDD',
  '--dsw-alias-markdown-citation': '#E4E4E4',
  '--dsw-alias-turn-trigger-bg': '#E4E4E4',
  '--dsw-alias-turn-trigger-bg-hover': '#DADADA',

  // Scrollbars
  '--dsw-alias-scrollbar-bg-l1': 'rgba(0, 0, 0, 0.16)',
  '--dsw-alias-scrollbar-bg-l2': 'rgba(0, 0, 0, 0.16)',
  '--dsw-alias-scrollbar-hover-l1': 'rgba(0, 0, 0, 0.30)',
  '--dsw-alias-scrollbar-hover-l2': 'rgba(0, 0, 0, 0.30)',

  // States & focus ring — pure charcoal black
  '--dsw-alias-state-business-primary': '#181818',
  '--dsw-alias-state-business-tertiary': '#E4E4E4',
  '--dsw-alias-state-done-primary': '#111111',
  '--dsw-alias-state-idle-primary': 'rgba(0, 0, 0, 0.26)',
  '--dsw-alias-switch-thumb': '#FFFFFF',
  '--dsw-alias-trajectory-accent': '#181818',
  '--dsw-focus-ring-color': 'rgba(24, 24, 24, 0.45)',

  // Toast / hovercard / tooltip
  '--dsw-alias-hovercard-bg': '#111111',
  '--dsw-alias-hovercard-label-primary': '#FFFFFF',
  '--dsw-alias-hovercard-label-secondary': 'rgba(255, 255, 255, 0.76)',
  '--dsw-alias-hovercard-label-tertiary': 'rgba(255, 255, 255, 0.62)',
  '--dsw-alias-hovercard-state-done': '#D4D4D4',
  '--dsw-alias-toast-bg': '#111111',
  '--dsw-alias-toast-label': '#FFFFFF',
  '--dsw-alias-toast-action': '#D4D4D4',
  '--dsw-alias-tooltip-bg': '#FFFFFF',
  '--dsw-alias-tooltip-key-bg': '#E4E4E4',
  '--dsw-alias-tooltip-label': '#262626',

  // Component specifics — #F8F8F8 stage/top bar/sidebar, white composer & pills, bordered gray bubbles
  '--dsw-specific-sidebar-fill': '#F8F8F8',
  '--dsw-specific-sidebar-nav-item-active': '#FFFFFF',
  '--dsw-specific-sidebar-nav-item-active-accent': '#181818',
  '--dsw-specific-sidebar-glass-fill': '#F8F8F8',
  '--dsw-specific-sidebar-glass-hover': '#EEEEEE',
  '--dsw-specific-sidebar-glass-collapsed-fill': 'transparent',
  '--dsw-specific-sidebar-glass-collapsed-hover': '#FFFFFF',
  '--dsw-specific-sidebar-tint': '#F8F8F8',
  '--dsw-specific-sidebar-right-flash': '#333333',
  '--dsw-specific-bubble': '#E4E4E4',
  '--dsw-specific-bubble-highlight': '#D4D4D4',
  '--dsw-specific-file-upload-track': 'rgba(0, 0, 0, 0.16)',
  '--dsw-specific-guide-hero': '#EEEEEE',
  '--dsw-specific-input-major': '#FFFFFF',
  '--dsw-specific-login-input': '#F7F7F7',
  '--dsw-specific-selector': '#FFFFFF',
  '--dsw-specific-tip': '#FFFFFF',
  '--dsw-menu-surface-fill': '#FFFFFF',
  '--dsw-alias-menu-group-header-fill': '#FFFFFF',
  '--dsw-specific-menu': '#FFFFFF',
});

