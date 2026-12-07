/**
 * Design tokens: dark charcoal with one lime accent. The only file that may
 * contain colour values; components read everything through `useTheme()`.
 *
 * Values started from the owner's style prompt (estimated by eye from a
 * screenshot) and were adjusted where contrast checks failed. Every pairing
 * that carries text or meaning is asserted in `__tests__/ui/theme.test.ts`.
 * Changes from the style prompt are listed in `docs/style-notes.md`.
 */

export type Palette = {
  /** Screen background and tab bar. */
  bgBase: string;
  /** Section cards. */
  bgCard: string;
  /** Rows and tiles inside a card, input fields. */
  bgCardRaised: string;
  /** Full-lime moments only: "Get ready" beat, SuccessPanel. */
  bgInverse: string;
  /** Accent as a FILL: primary buttons, active chip, progress fills. */
  accent: string;
  accentPressed: string;
  /** Translucent accent tint: icon wells, selected-row tint. */
  accentSoft: string;
  /**
   * Accent as TEXT, ICON or THIN STROKE on a bg* surface: key numbers, links.
   * Same as `accent` in dark; darkened in light so it stays readable.
   */
  accentText: string;
  textPrimary: string;
  textSecondary: string;
  /** Inactive but still usable controls, e.g. unselected tab labels. 4.5:1. */
  textInactive: string;
  /** Genuinely disabled controls only. Exempt from contrast minimums. */
  textDisabled: string;
  /** Any text or icon on `accent`, `accentPressed` or `bgInverse`. */
  textOnAccent: string;
  /** Decorative hairline inside cards. Never carries meaning. */
  divider: string;
  /** Outline that carries meaning (badge shapes, control borders). 3:1. */
  outline: string;
  /** Unfilled part of progress bars and rings. Decorative; the fill carries the value. */
  track: string;
  /** Destructive actions only. Readable as text on bg* surfaces. */
  danger: string;
  /** Safety and "see a doctor" cards only: icon and text colour. Never lime. */
  caution: string;
  /** Tinted background for caution cards. */
  cautionSoft: string;
  /** Dark gradient end over imagery, for text legibility. */
  scrim: string;
  /** Accent as a progress fill or ring stroke on a bg* surface. Lime in dark; darkened in light, where lime on white is invisible. */
  accentStroke: string;
  /** Text and icons over imagery (always above the scrim, so the same in both themes). */
  textOnImage: string;
  /** Small controls and badges placed over imagery. */
  bgOnImage: string;
  /** Soft dark tint on lime surfaces (SuccessPanel ring). */
  onAccentSoft: string;
  /** The single shadow in the app, under the floating add button. */
  shadow: string;
};

export const palettes: { light: Palette; dark: Palette } = {
  dark: {
    bgBase: '#17181C',
    bgCard: '#26272D',
    bgCardRaised: '#2F3037',
    bgInverse: '#D6FF5C',
    accent: '#D6FF5C',
    accentPressed: '#C2EB45',
    accentSoft: 'rgba(214,255,92,0.14)',
    accentText: '#D6FF5C',
    textPrimary: '#FFFFFF',
    textSecondary: '#A3A5AE',
    textInactive: '#A3A5AE',
    textDisabled: '#6B6D76',
    textOnAccent: '#1B1C20',
    divider: 'rgba(255,255,255,0.10)',
    outline: '#A3A5AE',
    track: '#44464F',
    danger: '#FF6B6B',
    caution: '#FFC857',
    cautionSoft: 'rgba(255,200,87,0.14)',
    scrim: 'rgba(23,24,28,0.88)',
    accentStroke: '#D6FF5C',
    textOnImage: '#FFFFFF',
    bgOnImage: 'rgba(23,24,28,0.72)',
    onAccentSoft: 'rgba(27,28,32,0.12)',
    shadow: '#000000',
  },
  light: {
    bgBase: '#F4F5F0',
    bgCard: '#FFFFFF',
    bgCardRaised: '#ECEEE6',
    bgInverse: '#D6FF5C',
    accent: '#D6FF5C',
    accentPressed: '#C2EB45',
    accentSoft: 'rgba(70,92,0,0.12)',
    accentText: '#465C00',
    textPrimary: '#1B1C20',
    textSecondary: '#5A5C64',
    textInactive: '#5A5C64',
    textDisabled: '#8A8D96',
    textOnAccent: '#1B1C20',
    divider: 'rgba(27,28,32,0.10)',
    outline: '#5A5C64',
    track: '#D5D8CE',
    danger: '#B3261E',
    caution: '#7A5200',
    cautionSoft: 'rgba(122,82,0,0.12)',
    scrim: 'rgba(23,24,28,0.88)',
    accentStroke: '#465C00',
    textOnImage: '#FFFFFF',
    bgOnImage: 'rgba(23,24,28,0.72)',
    onAccentSoft: 'rgba(27,28,32,0.12)',
    shadow: '#000000',
  },
};

/** 4-point scale. Keys are the point values. */
export const spacing = {
  s4: 4,
  s8: 8,
  s12: 12,
  s16: 16,
  s20: 20,
  s24: 24,
  s32: 32,
} as const;

/** Layout constants derived from the scale. */
export const layout = {
  screenPadding: spacing.s16,
  cardPadding: spacing.s20,
  cardGap: spacing.s12,
} as const;

export const radius = {
  /** Rounded-square icon buttons and chevron boxes. */
  small: 12,
  /** Section cards, image cards. */
  card: 28,
  /** Rows and tiles inside cards. */
  inner: 20,
  /** Bottom sheets, full-lime panels. */
  sheet: 36,
  /** Buttons, chips, segmented controls, badges, progress bars. */
  pill: 999,
} as const;

export type FontWeight = '400' | '500' | '600' | '700';

/**
 * Plus Jakarta Sans, one family name per weight (the names registered by
 * `@expo-google-fonts/plus-jakarta-sans`). `Text` uses these once the fonts
 * have loaded and falls back to the system font with `fontWeight` otherwise.
 */
export const fontFamilies: Record<FontWeight, string> = {
  '400': 'PlusJakartaSans_400Regular',
  '500': 'PlusJakartaSans_500Medium',
  '600': 'PlusJakartaSans_600SemiBold',
  '700': 'PlusJakartaSans_700Bold',
};

type TypeStyle = { fontSize: number; lineHeight: number; fontWeight: FontWeight };

/**
 * Type scale. Sizes are scalable units: the system font-size setting
 * multiplies both, so never pair these with `allowFontScaling={false}`.
 */
export const typography = {
  /** Countdown and timer numerals. */
  display: { fontSize: 80, lineHeight: 88, fontWeight: '700' },
  /** Key numbers, in `accentText`. */
  stat: { fontSize: 30, lineHeight: 36, fontWeight: '700' },
  /** Screen titles, hero titles. */
  title: { fontSize: 22, lineHeight: 28, fontWeight: '600' },
  /** Card headings. */
  cardTitle: { fontSize: 18, lineHeight: 24, fontWeight: '600' },
  /** Paragraphs. */
  body: { fontSize: 15, lineHeight: 22, fontWeight: '400' },
  bodyStrong: { fontSize: 15, lineHeight: 22, fontWeight: '600' },
  /** Button labels. */
  button: { fontSize: 16, lineHeight: 22, fontWeight: '600' },
  /** Chips, row metadata. */
  label: { fontSize: 13, lineHeight: 18, fontWeight: '500' },
  /** Secondary text, in `textSecondary`. */
  caption: { fontSize: 12, lineHeight: 16, fontWeight: '400' },
} as const satisfies Record<string, TypeStyle>;

export type TextVariant = keyof typeof typography;

/** Motion: short and soft. Honour Reduce Motion at the call site. */
export const motion = {
  fast: 150,
  base: 200,
  slow: 250,
} as const;

/** Minimum touch target: 44pt (iOS HIG) / 48dp (Material). 48 satisfies both. */
export const minTouchTarget = 48;

/** Readable line length cap for tablets and web. */
export const maxContentWidth = 720;

export type ColorScheme = 'light' | 'dark';

export type Theme = {
  scheme: ColorScheme;
  colors: Palette;
  spacing: typeof spacing;
  layout: typeof layout;
  radius: typeof radius;
  typography: typeof typography;
  fontFamilies: typeof fontFamilies;
  motion: typeof motion;
  minTouchTarget: number;
};

const shared = { spacing, layout, radius, typography, fontFamilies, motion, minTouchTarget };

export const themes: { light: Theme; dark: Theme } = {
  light: { scheme: 'light', colors: palettes.light, ...shared },
  dark: { scheme: 'dark', colors: palettes.dark, ...shared },
};
