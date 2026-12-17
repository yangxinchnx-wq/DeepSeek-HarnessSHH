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
 * Preset 3: 液态玻璃 (Liquid Glass) — the Aurora neutral field with a real
 * refractive glass material on the navigation layer and on the one floating
 * card.
 *
 * Palette — Aurora (the single source of truth for this theme):
 * - surface-base      #FAF9F6  — the canvas; nothing stacks on top of it
 * - surface-raised    #FFFFFF  — cards, rows, menus
 * - surface-elevated  #FFFFFF  — overlays
 * - content-primary   #1A1A1A  — headings and body ink
 * - content-secondary #6B7280  — captions and secondary text
 * - action-primary    #4F46E5  — the single accent (one per screen)
 * - status-danger     #EF4444
 * Every other value is a derivation of those seven (color-mix / alpha), never
 * an invented hex.
 *
 * Material — the Aurora `glass` block: blur 16, alpha 0.14, border 0.28,
 * shadow 0.22, saturate 1.6. Glass is a controlled exception: it lives on the
 * navigation layer (sidebar + header) and on one floating card (the composer).
 * Body copy never sits on glass, glass never nests inside glass, and the whole
 * material degrades to solid surfaces without backdrop-filter or under
 * prefers-reduced-transparency.
 */
export const PRESET3_THEME_TOKENS: Readonly<Record<string, string>> = Object.freeze({
  // Surfaces — Aurora base, raised plate, quiet well tint
  '--dsw-alias-bg-base': '#FAF9F6',
  '--dsw-alias-bg-layer-1': '#FFFFFF',
  '--dsw-alias-bg-layer-2': '#FFFFFF',
  '--dsw-alias-bg-layer-3': 'color-mix(in srgb, #1A1A1A 4%, #FAF9F6)',
  '--dsw-alias-bg-module-platform': 'color-mix(in srgb, #1A1A1A 3%, #FAF9F6)',
  '--dsw-alias-bg-overlay': 'rgba(255, 255, 255, 0.88)',
  '--dsw-alias-bg-multi-select': 'color-mix(in srgb, #1A1A1A 4%, #FAF9F6)',
  '--dsw-alias-bg-skeleton': 'rgba(26, 26, 26, 0.06)',
  '--dsw-alias-bg-document-preview': 'color-mix(in srgb, #1A1A1A 4%, #FAF9F6)',
  '--dsw-alias-bg-document-selection': 'color-mix(in srgb, #4F46E5 22%, transparent)',
  '--dsw-alias-bg-presentation-stage': '#1A1A1A',
  '--dsw-alias-bg-mask-1': 'rgba(26, 26, 26, 0.24)',
  '--dsw-alias-bg-mask-2': 'rgba(26, 26, 26, 0.12)',
  '--dsw-alias-bg-mask-3': 'rgba(26, 26, 26, 0.48)',
  '--dsw-alias-bg-mask-photo': 'rgba(26, 26, 26, 0.88)',
  '--dsw-alias-bg-mask-drop': 'rgba(255, 255, 255, 0.70)',

  // Hairlines — ink at 6/8/10/14%
  '--dsw-alias-border-l1': 'rgba(26, 26, 26, 0.06)',
  '--dsw-alias-border-l2': 'rgba(26, 26, 26, 0.08)',
  '--dsw-alias-border-l2-darkmode-thin': 'rgba(26, 26, 26, 0.08)',
  '--dsw-alias-border-l3': 'rgba(26, 26, 26, 0.10)',
  '--dsw-alias-border-l4': 'rgba(26, 26, 26, 0.14)',
  '--dsw-alias-border-selected': 'color-mix(in srgb, #4F46E5 55%, transparent)',
  '--dsw-alias-border-inverted': 'rgba(0, 0, 0, 0)',
  '--dsw-alias-border-inverted2': 'rgba(0, 0, 0, 0)',

  // Brand & buttons — one accent, indigo, with white ink
  '--dsw-alias-brand-primary': '#4F46E5',
  '--dsw-alias-brand-primary-new-colorprimary-new-color': '#4F46E5',
  '--dsw-alias-brand-primary-invert': '#FFFFFF',
  '--dsw-alias-brand-text': '#4F46E5',
  '--dsw-alias-button-primary-fill': '#4F46E5',
  '--dsw-alias-button-primary-hover': 'color-mix(in srgb, #4F46E5 88%, #1A1A1A)',
  '--dsw-alias-button-primary-dimmed': 'color-mix(in srgb, #4F46E5 16%, #FFFFFF)',
  '--dsw-alias-button-info-fill': '#4F46E5',
  '--dsw-alias-button-info-hover': 'color-mix(in srgb, #4F46E5 88%, #1A1A1A)',
  '--dsw-alias-button-contrast-fill': '#1A1A1A',
  '--dsw-alias-button-elevated-fill': 'rgba(255, 255, 255, 0.72)',
  '--dsw-alias-button-floating-fill': 'rgba(255, 255, 255, 0.66)',
  '--dsw-alias-button-floating-hover': 'rgba(255, 255, 255, 0.86)',
  '--dsw-alias-button-ghost-active-border': 'rgba(26, 26, 26, 0.32)',
  '--dsw-alias-button-ghost-active-fill': 'color-mix(in srgb, #1A1A1A 6%, #FFFFFF)',
  '--dsw-alias-button-ghost-active-hover': 'color-mix(in srgb, #1A1A1A 4%, #FFFFFF)',
  '--dsw-alias-button-tool-bar-fill-invisible': 'rgba(26, 26, 26, 0.36)',
  '--dsw-alias-button-tool-bar-fill': 'rgba(26, 26, 26, 0.50)',
  '--dsw-alias-button-tool-bar-hover': 'rgba(26, 26, 26, 0.60)',
  '--dsw-alias-appearance-selected-fill': 'color-mix(in srgb, #4F46E5 12%, #FFFFFF)',
  '--dsw-alias-appearance-selected-border': 'color-mix(in srgb, #4F46E5 60%, transparent)',

  // Cards, charts, illustration
  '--dsw-alias-card-fill': '#FFFFFF',
  '--dsw-alias-card-fill-hover': 'color-mix(in srgb, #1A1A1A 3%, #FFFFFF)',
  '--dsw-alias-card-tile-fill': 'rgba(255, 255, 255, 0.55)',
  '--dsw-alias-chart-messages': '#4F46E5',
  '--dsw-alias-chart-system': '#6B7280',
  '--dsw-alias-chart-tools': '#1A1A1A',
  '--dsw-alias-illustration-background': 'color-mix(in srgb, #1A1A1A 4%, #FAF9F6)',
  '--dsw-alias-illustration-backing': 'color-mix(in srgb, #1A1A1A 8%, #FAF9F6)',
  '--dsw-alias-illustration-detail': 'color-mix(in srgb, #1A1A1A 8%, #FAF9F6)',
  '--dsw-alias-illustration-surface': 'color-mix(in srgb, #1A1A1A 3%, #FFFFFF)',
  '--dsw-alias-illustration-inset': 'color-mix(in srgb, #1A1A1A 3%, #FFFFFF)',
  '--dsw-alias-illustration-shadow': 'color-mix(in srgb, #1A1A1A 3%, #FFFFFF)',

  // Interactive states
  '--dsw-alias-interactive-bg-hover': 'rgba(26, 26, 26, 0.05)',
  '--dsw-alias-interactive-bg-hover-accent': 'color-mix(in srgb, #4F46E5 12%, transparent)',
  '--dsw-alias-interactive-bg-hover-solid': 'color-mix(in srgb, #1A1A1A 4%, #FFFFFF)',
  '--dsw-alias-interactive-bg-active': 'color-mix(in srgb, #4F46E5 18%, transparent)',

  // Typography & icons — ink primary, grey secondary
  '--dsw-alias-label-primary': '#1A1A1A',
  '--dsw-alias-label-primary-dimmed': 'color-mix(in srgb, #1A1A1A 86%, #FAF9F6)',
  '--dsw-alias-label-primary-bluish': '#1A1A1A',
  '--dsw-alias-label-primary-foreground': '#FFFFFF',
  '--dsw-alias-label-primary-inverted': '#FFFFFF',
  '--dsw-alias-label-secondary': '#6B7280',
  '--dsw-alias-label-tertiary': 'color-mix(in srgb, #6B7280 82%, #FAF9F6)',
  '--dsw-alias-label-caption': 'color-mix(in srgb, #6B7280 82%, #FAF9F6)',
  '--dsw-alias-label-dimmed': 'color-mix(in srgb, #6B7280 88%, #1A1A1A)',
  '--dsw-alias-label-on-color': '#FFFFFF',
  '--dsw-alias-label-document-preview': '#1A1A1A',
  '--dsw-alias-label-shimmer': 'color-mix(in srgb, #1A1A1A 30%, transparent)',
  '--dsw-alias-label-deep-diving': 'color-mix(in srgb, #4F46E5 70%, #1A1A1A)',
  '--dsw-alias-label-deep-diving-shimmer': 'color-mix(in srgb, #4F46E5 30%, #1A1A1A)',
  '--dsw-alias-menu-icon': '#1A1A1A',
  '--dsw-alias-link': '#4F46E5',

  // Markdown / code surfaces
  '--dsw-alias-markdown-code-block': 'color-mix(in srgb, #1A1A1A 4%, #FFFFFF)',
  '--dsw-alias-markdown-code-block-banner': 'color-mix(in srgb, #1A1A1A 4%, #FFFFFF)',
  '--dsw-alias-markdown-inline-code': 'color-mix(in srgb, #1A1A1A 3%, #FFFFFF)',
  '--dsw-alias-markdown-code-segment-selected': '#FFFFFF',
  '--dsw-alias-markdown-code-segment-unselected': 'color-mix(in srgb, #1A1A1A 4%, #FFFFFF)',
  '--dsw-alias-markdown-placeholder': 'color-mix(in srgb, #1A1A1A 6%, #FFFFFF)',
  '--dsw-alias-markdown-tag': 'color-mix(in srgb, #1A1A1A 4%, #FFFFFF)',
  '--dsw-alias-markdown-citation': 'color-mix(in srgb, #1A1A1A 4%, #FFFFFF)',
  '--dsw-alias-turn-trigger-bg': 'color-mix(in srgb, #1A1A1A 4%, #FFFFFF)',
  '--dsw-alias-turn-trigger-bg-hover': 'rgba(26, 26, 26, 0.05)',

  // Scrollbars
  '--dsw-alias-scrollbar-bg-l1': 'color-mix(in srgb, #1A1A1A 12%, #FFFFFF)',
  '--dsw-alias-scrollbar-bg-l2': 'color-mix(in srgb, #1A1A1A 12%, #FFFFFF)',
  '--dsw-alias-scrollbar-hover-l1': 'color-mix(in srgb, #1A1A1A 20%, #FFFFFF)',
  '--dsw-alias-scrollbar-hover-l2': 'color-mix(in srgb, #1A1A1A 20%, #FFFFFF)',

  // States — one accent carries the active state
  '--dsw-alias-state-business-primary': '#4F46E5',
  '--dsw-alias-state-business-tertiary': 'color-mix(in srgb, #4F46E5 16%, #FFFFFF)',
  '--dsw-alias-state-done-primary': '#1A1A1A',
  '--dsw-alias-state-idle-primary': 'color-mix(in srgb, #1A1A1A 24%, #FFFFFF)',
  '--dsw-alias-switch-thumb': '#FFFFFF',
  '--dsw-alias-trajectory-accent': '#4F46E5',

  // Dark-on-light overlays (hovercard / toast / tooltip)
  '--dsw-alias-hovercard-bg': '#1A1A1A',
  '--dsw-alias-hovercard-label-primary': '#FFFFFF',
  '--dsw-alias-hovercard-label-secondary': 'color-mix(in srgb, #FFFFFF 72%, #1A1A1A)',
  '--dsw-alias-hovercard-label-tertiary': 'color-mix(in srgb, #FFFFFF 60%, #1A1A1A)',
  '--dsw-alias-hovercard-state-done': 'color-mix(in srgb, #4F46E5 55%, #FFFFFF)',
  '--dsw-alias-toast-bg': '#1A1A1A',
  '--dsw-alias-toast-label': '#FFFFFF',
  '--dsw-alias-toast-action': 'color-mix(in srgb, #4F46E5 55%, #FFFFFF)',
  '--dsw-alias-tooltip-bg': '#1A1A1A',
  '--dsw-alias-tooltip-key-bg': 'color-mix(in srgb, #FFFFFF 18%, #1A1A1A)',
  '--dsw-alias-tooltip-label': '#FFFFFF',

  // Component specifics — the sidebar is the glass navigation layer
  '--dsw-specific-sidebar-fill': 'rgba(255, 255, 255, 0.14)',
  '--dsw-specific-sidebar-nav-item-active': 'color-mix(in srgb, #4F46E5 16%, transparent)',
  '--dsw-specific-sidebar-nav-item-active-accent': '#4F46E5',
  '--dsw-specific-sidebar-glass-fill': 'rgba(255, 255, 255, 0.10)',
  '--dsw-specific-sidebar-glass-hover': 'rgba(255, 255, 255, 0.16)',
  '--dsw-specific-sidebar-glass-collapsed-fill': 'transparent',
  '--dsw-specific-sidebar-glass-collapsed-hover': 'rgba(255, 255, 255, 0.12)',
  '--dsw-specific-sidebar-tint': 'color-mix(in srgb, #4F46E5 8%, transparent)',
  '--dsw-specific-sidebar-right-flash': '#4F46E5',
  '--dsw-specific-bubble': 'color-mix(in srgb, #4F46E5 10%, #FFFFFF)',
  '--dsw-specific-bubble-highlight': 'color-mix(in srgb, #4F46E5 16%, #FFFFFF)',
  '--dsw-specific-file-upload-track': 'rgba(26, 26, 26, 0.10)',
  '--dsw-specific-guide-hero': 'color-mix(in srgb, #1A1A1A 6%, #FAF9F6)',
  '--dsw-specific-input-major': '#FFFFFF',
  '--dsw-specific-login-input': '#FFFFFF',
  '--dsw-specific-selector': 'color-mix(in srgb, #1A1A1A 4%, #FFFFFF)',
  '--dsw-specific-tip': 'color-mix(in srgb, #1A1A1A 5%, #FFFFFF)',
  '--dsw-menu-surface-fill': 'rgba(255, 255, 255, 0.92)',
  '--dsw-alias-menu-group-header-fill': 'rgba(255, 255, 255, 0.92)',
  '--dsw-specific-menu': 'rgba(255, 255, 255, 0.92)',
});

/**
 * The Aurora `glass` block — the one controlled material exception of this
 * theme. Exported so the builder, the fallback rules and the tests all read
 * the same five numbers.
 */
export const PRESET3_GLASS_TOKENS: Readonly<Record<string, string>> = Object.freeze({
  '--glass-blur': '16px',
  '--glass-alpha': '0.14',
  '--glass-border': '0.28',
  '--glass-shadow': '0.22',
  '--glass-saturate': '1.6',
});

/**
 * Preset 4: Lapis Lazuli — a LIGHT theme built as a unified 5-role color
 * system from the "Ruri / Lapis lazuli" swatch card. Every value maps to a
 * role and traces back to one of the four card stops (or its alpha blend):
 *
 * - Primary   #3E6D8C (43%, steel blue)   — brand, primary buttons, active borders
 * - Secondary #19213D (0%, deep navy)     — headings, body ink, deep emphasis
 * - Accent    #87ADE4 (69%, bright azure) — highlight, links, glow, selected tint
 * - Neutral   #E4E8E4 (100%, pale mist)   — canvas / surface / border neutrals
 * - Status    cool-leaning success/warning/danger, harmonized with the navy card
 *
 * Light-mode clarity is preserved: pale canvas, dark ink, steel-blue structure.
 */
export const PRESET4_THEME_TOKENS: Readonly<Record<string, string>> = Object.freeze({
  // Neutral — pale mist canvas & layered surfaces (card stop 100% → white)
  '--dsw-alias-bg-base': '#E4E8E4',
  '--dsw-alias-bg-layer-1': '#EEF2F7',
  '--dsw-alias-bg-layer-2': '#F8FAFC',
  '--dsw-alias-bg-layer-3': '#D5DDE7',
  '--dsw-alias-bg-module-platform': '#EAF0F6',
  '--dsw-alias-bg-overlay': 'rgba(244, 247, 250, 0.92)',
  // Neutral borders — steel-blue tint so structure reads as "lapis", not gray
  '--dsw-alias-border-l1': 'rgba(62, 109, 140, 0.34)',
  '--dsw-alias-border-l2': 'rgba(62, 109, 140, 0.16)',
  '--dsw-alias-border-l3': 'rgba(62, 109, 140, 0.10)',
  '--dsw-alias-border-l4': 'rgba(62, 109, 140, 0.24)',
  // Secondary ink — deep navy (stop 0%) for headings/body
  '--dsw-alias-label-primary': '#19213D',
  '--dsw-alias-label-secondary': '#3E6D8C', // primary steel for secondary text
  '--dsw-alias-label-tertiary': '#4E6580', // deepened for AA on pale neutral
  '--dsw-alias-label-caption': '#4E6580',
  // Primary controls
  '--dsw-alias-button-floating-fill': 'rgba(238, 242, 247, 0.92)',
  '--dsw-alias-button-floating-hover': 'rgba(255, 255, 255, 0.98)',
  '--dsw-alias-button-elevated-fill': 'rgba(248, 250, 252, 0.96)',
  // Accent (stop 69%) — business primary + interactive states
  '--dsw-alias-state-business-primary': '#87ADE4',
  '--dsw-alias-state-business-tertiary': 'rgba(135, 173, 228, 0.22)',
  '--dsw-alias-interactive-bg-hover': 'rgba(62, 109, 140, 0.12)',
  '--dsw-alias-interactive-bg-active': 'rgba(135, 173, 228, 0.28)',
  // Sidebar & surfaces
  '--dsw-specific-sidebar-fill': 'rgba(228, 233, 238, 0.90)',
  '--dsw-specific-sidebar-nav-item-active': 'rgba(255, 255, 255, 0.96)',
  '--dsw-specific-sidebar-nav-item-active-accent': '#3E6D8C',
  '--dsw-specific-input-major': '#EEF2F7',
  '--dsw-specific-selector': 'rgba(255, 255, 255, 0.95)',
  '--dsw-specific-bubble': 'rgba(255, 255, 255, 0.96)',
  '--dsw-specific-bubble-highlight': '#FFFFFF',
  '--dsw-menu-surface-fill': 'rgba(248, 250, 252, 0.98)',
  '--dsw-specific-menu': 'rgba(248, 250, 252, 0.98)',
  '--dsw-alias-menu-icon': '#19213D',
  '--dsw-alias-label-primary-dimmed': '#33415C',
  '--dsw-alias-label-dimmed': '#4E6580',
  // Status — cool-leaning, harmonized with the navy/steel card
  '--dsw-alias-state-success': '#2E7D6B',
  '--dsw-alias-state-success-surface': 'rgba(46, 125, 107, 0.12)',
  '--dsw-alias-state-warning': '#8A5E28',
  '--dsw-alias-state-warning-surface': 'rgba(138, 94, 40, 0.12)',
  '--dsw-alias-state-danger': '#B05252',
  '--dsw-alias-state-danger-surface': 'rgba(176, 82, 82, 0.12)',
  '--dsw-alias-state-info': '#3E6D8C',
  '--dsw-alias-state-info-surface': 'rgba(62, 109, 140, 0.12)',
});
