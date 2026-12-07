import { minTouchTarget, palettes, radius, spacing, type Palette } from '@/ui/theme/tokens';

type Rgb = [number, number, number];

function parse(colour: string): { rgb: Rgb; alpha: number } {
  if (colour.startsWith('#')) {
    const rgb = [1, 3, 5].map((i) => parseInt(colour.slice(i, i + 2), 16)) as Rgb;
    return { rgb, alpha: 1 };
  }
  const parts = colour.match(/[\d.]+/g);
  if (!parts || parts.length < 3) throw new Error(`Unparseable colour: ${colour}`);
  const [r, g, b, a = '1'] = parts;
  return { rgb: [Number(r), Number(g), Number(b)], alpha: Number(a) };
}

/** Flattens a possibly translucent colour onto an opaque background. */
function over(colour: string, background: string): Rgb {
  const fg = parse(colour);
  const bg = parse(background).rgb;
  return fg.rgb.map((v, i) => Math.round(v * fg.alpha + bg[i] * (1 - fg.alpha))) as Rgb;
}

function luminance(rgb: Rgb): number {
  const [r, g, b] = rgb
    .map((v) => v / 255)
    .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function ratio(a: Rgb, b: Rgb): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/** Contrast of `fg` on `bg`, where `bg` may itself be a tint over `under`. */
function contrast(fg: string, bg: string, under?: string): number {
  const background = under ? over(bg, under) : parse(bg).rgb;
  return ratio(parse(fg).rgb, background);
}

const SURFACES = ['bgBase', 'bgCard', 'bgCardRaised'] as const satisfies readonly (keyof Palette)[];
const TEXT = [
  'textPrimary',
  'textSecondary',
  'textInactive',
  'accentText',
  'caution',
  'danger',
] as const satisfies readonly (keyof Palette)[];

describe.each(['dark', 'light'] as const)('%s palette', (scheme) => {
  const p = palettes[scheme];

  it('meets 4.5:1 for every text colour on every surface', () => {
    for (const surface of SURFACES) {
      for (const colour of TEXT) {
        expect({ colour, surface, ok: contrast(p[colour], p[surface]) >= 4.5 }).toEqual({
          colour,
          surface,
          ok: true,
        });
      }
    }
  });

  it('meets 4.5:1 for text on every lime fill', () => {
    for (const fill of [p.accent, p.accentPressed, p.bgInverse]) {
      expect(contrast(p.textOnAccent, fill)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('keeps accent and primary text readable on the accent tint', () => {
    for (const surface of SURFACES) {
      expect(contrast(p.accentText, p.accentSoft, p[surface])).toBeGreaterThanOrEqual(4.5);
      expect(contrast(p.textPrimary, p.accentSoft, p[surface])).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('keeps caution and primary text readable on the caution tint', () => {
    for (const surface of SURFACES) {
      expect(contrast(p.caution, p.cautionSoft, p[surface])).toBeGreaterThanOrEqual(4.5);
      expect(contrast(p.textPrimary, p.cautionSoft, p[surface])).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('meets 3:1 for meaningful outlines on every surface', () => {
    for (const surface of SURFACES) {
      expect(contrast(p.outline, p[surface])).toBeGreaterThanOrEqual(3);
    }
  });

  it('keeps white text readable over the image scrim', () => {
    expect(contrast('#FFFFFF', p.scrim, '#FFFFFF')).toBeGreaterThanOrEqual(4.5);
  });

  it('never uses the brand accent for safety colours', () => {
    expect(p.caution).not.toBe(p.accent);
    expect(p.caution).not.toBe(p.accentText);
    expect(p.danger).not.toBe(p.accent);
  });
});

it('progress fill is distinguishable from its track (3:1) in dark, the default theme', () => {
  expect(contrast(palettes.dark.accent, palettes.dark.track)).toBeGreaterThanOrEqual(3);
});

it('uses the 4-point spacing scale and the specified radii', () => {
  expect(Object.values(spacing)).toEqual([4, 8, 12, 16, 20, 24, 32]);
  expect(radius).toEqual({ small: 12, card: 28, inner: 20, sheet: 36, pill: 999 });
});

it('touch targets are at least 44pt / 48dp', () => {
  expect(minTouchTarget).toBeGreaterThanOrEqual(48);
});
