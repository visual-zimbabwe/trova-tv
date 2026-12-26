const GOLD_ACCENT = '#D4A853';
const GOLD_LIGHT = '#E6C16E';
const GOLD_DEEP = '#B5862F';

/**
 * 10-Foot Living-Room Cinema Design System (960x540 dp @ 2.0x = 1920x1080 px).
 * Aligned with Trova Mobile's #040301 warm cinema-black palette and Apple TV+
 * spatial breathing room:
 * - Warm cinema-black canvas (#040301) with zero boxed containers.
 * - Warm gold (#D4A853 / #E6C16E) for active/selected states & focus rims.
 * - Crimson-velvet for exclude filter states.
 * - Generous 48dp horizontal overscan safe margin & 16:9 landscape cards (264x148dp).
 * - Minimum readable typography is 13dp (26px at 1080p).
 */
export const TV_COLORS = {
  canvas: '#040301',
  surface: '#0E0B07',
  surfaceElevated: '#18130D',
  glassPill: 'rgba(20, 16, 11, 0.86)',
  glassPillBorder: 'rgba(245, 238, 225, 0.10)',
  gold: GOLD_ACCENT,
  goldLight: GOLD_LIGHT,
  goldDeep: GOLD_DEEP,
  goldInk: '#140E03',
  goldSubtle: 'rgba(212, 168, 83, 0.16)',
  excludeFill: 'rgba(255, 75, 64, 0.28)',
  excludeBorder: 'rgba(255, 75, 64, 0.65)',
  excludeText: '#FFE8E6',
  textPrimary: '#F5EEE1',
  textSecondary: '#C7C1B7',
  textMuted: '#8F897F',
};

export const TV_GRADIENTS = {
  selection: [GOLD_LIGHT, GOLD_ACCENT, GOLD_DEEP],
  exclude: ['rgba(255, 75, 64, 0.32)', 'rgba(255, 75, 64, 0.08)'],
  cardScrim: [
    'transparent',
    'rgba(4, 3, 1, 0.22)',
    'rgba(4, 3, 1, 0.72)',
    'rgba(4, 3, 1, 0.94)',
  ],
  heroScrimBottom: [
    'transparent',
    'rgba(4, 3, 1, 0.30)',
    'rgba(4, 3, 1, 0.84)',
    '#040301',
  ],
  heroScrimLeft: [
    '#040301',
    'rgba(4, 3, 1, 0.88)',
    'rgba(4, 3, 1, 0.40)',
    'transparent',
  ],
};

export const TV_FOCUS = {
  ringColor: 'rgba(255, 244, 220, 0.85)',
  goldRingColor: GOLD_LIGHT,
  ringWidth: 2.5,
  gapColor: '#040301',
  glow: '0px 0px 26px 3px rgba(255, 244, 220, 0.30)',
  goldGlow: '0px 0px 28px 3px rgba(212, 168, 83, 0.38)',
  scale: 1.06,
  scaleSmall: 1.04,
  surface: 'rgba(255, 244, 220, 0.12)',
};

export const TV_ACTIVE = {
  text: GOLD_ACCENT,
  underline: GOLD_ACCENT,
  underlineWidth: 2,
};

export const TV_SELECTED = {
  fill: GOLD_ACCENT,
  text: '#140E03',
};

export const TV_TYPE = {
  hero: 36,
  h1: 26,
  railTitle: 20,
  cardTitle: 15,
  body: 16,
  meta: 14,
  button: 16,
  eyebrow: 13,
  badge: 13,
  MIN: 13,
};

export const TV_SPACE = {
  railCollapsedWidth: 68,
  railExpandedWidth: 240,
  stageLeft: 96,
  overscanX: 48,
  overscanY: 28,
  topNavHeight: 68,
  cardGap: 22,
  railGap: 32,
  targetMin: 48,
  chipMin: 42,
};

export const TV_CARD = {
  // Primary Apple TV+ 16:9 landscape card (3 cards breathe cleanly across 960dp)
  landscapeW: 264,
  landscapeH: 148,
  landscapeCompactW: 224,
  landscapeCompactH: 126,
  landscapeLargeW: 304,
  landscapeLargeH: 171,
  // Legacy / explicit portrait & compatibility aliases
  backdropW: 264,
  backdropH: 148,
  gridW: 264,
  gridH: 148,
  compactW: 224,
  compactH: 126,
  posterW: 164,
  posterH: 246,
};
