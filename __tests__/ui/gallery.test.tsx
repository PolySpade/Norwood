import { fireEvent, render, screen } from '@testing-library/react-native';
import fs from 'node:fs';
import path from 'node:path';
import type { ReactElement } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import '@/i18n';
import GalleryRoute from '@/app/dev/gallery';
import { getContent } from '@/content';
import { GalleryScreen } from '@/dev/GalleryScreen';
import { galleryStrings } from '@/dev/gallery-strings';
import { palettes } from '@/ui/theme/tokens';

const mockRedirects: string[] = [];

jest.mock('expo-router', () => ({
  Redirect: ({ href }: { href: string }) => {
    mockRedirects.push(href);
    return null;
  },
  useRouter: () => ({ canGoBack: () => false, back: jest.fn(), replace: jest.fn(), push: jest.fn() }),
}));

const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};

function withSafeArea(element: ReactElement) {
  return <SafeAreaProvider initialMetrics={METRICS}>{element}</SafeAreaProvider>;
}

const ROOT = path.resolve(__dirname, '../..');
const GALLERY_FILES = ['src/dev/GalleryScreen.tsx', 'src/dev/gallery-strings.ts', 'src/app/dev/gallery.tsx'];

function allStrings(value: unknown): string[] {
  if (typeof value === 'string') return [value];
  if (typeof value === 'function') return [String(value(30))];
  if (Array.isArray(value)) return value.flatMap(allStrings);
  if (value && typeof value === 'object') return Object.values(value).flatMap(allStrings);
  return [];
}

describe('style gallery', () => {
  it('previews every component group from the style prompt', async () => {
    await render(withSafeArea(<GalleryScreen onBack={jest.fn()} />));

    for (const title of Object.values(galleryStrings.sections)) {
      expect(screen.getByTestId(`gallery-group-${title}`)).toBeTruthy();
    }
    expect(screen.getByTestId(`gallery-group-${galleryStrings.scheme.heading}`)).toBeTruthy();
  });

  it('shows a swatch for every colour token', async () => {
    await render(withSafeArea(<GalleryScreen onBack={jest.fn()} />));

    for (const name of Object.keys(palettes.dark)) {
      expect(screen.getByTestId(`gallery-swatch-${name}`)).toBeTruthy();
    }
  });

  it('labels the five grade badges from the content database', async () => {
    await render(withSafeArea(<GalleryScreen onBack={jest.fn()} />));
    const scale = getContent().meta.grade_scale;

    for (const grade of ['A', 'B', 'C', 'D', 'W'] as const) {
      expect(screen.getByTestId(`gallery-grade-${grade}`).props.accessibilityLabel).toBe(
        `${grade}: ${scale[grade]}`,
      );
    }
  });

  it('lets the progress previews be driven up and down', async () => {
    await render(withSafeArea(<GalleryScreen onBack={jest.fn()} />));
    const now = () => screen.getByTestId('gallery-progress-bar').props.accessibilityValue.now;

    expect(now()).toBe(40);
    await fireEvent.press(screen.getByTestId('gallery-progress-more'));
    expect(now()).toBe(60);
    await fireEvent.press(screen.getByTestId('gallery-progress-less'));
    await fireEvent.press(screen.getByTestId('gallery-progress-less'));
    expect(now()).toBe(20);
  });

  it('steps the countdown preview with Next', async () => {
    await render(withSafeArea(<GalleryScreen onBack={jest.fn()} />));
    const [first, second] = galleryStrings.countdown.steps;

    expect(screen.getByText(first)).toBeTruthy();
    await fireEvent.press(screen.getByTestId('gallery-countdown-pair-next'));
    expect(screen.getByText(second)).toBeTruthy();
  });

  it('opens the add sheet from its preview button', async () => {
    await render(withSafeArea(<GalleryScreen onBack={jest.fn()} />));

    expect(screen.queryByTestId('add-sheet-row-routine')).toBeNull();
    await fireEvent.press(screen.getByTestId('gallery-open-add-sheet'));
    expect(await screen.findByTestId('add-sheet-row-routine')).toBeTruthy();
  });

  it('calls onBack from the back button, which has a label', async () => {
    const onBack = jest.fn();
    await render(withSafeArea(<GalleryScreen onBack={onBack} />));
    const back = screen.getByTestId('gallery-back');

    expect(back.props.accessibilityLabel).toBe(galleryStrings.back);
    await fireEvent.press(back);
    expect(onBack).toHaveBeenCalledTimes(1);
  });
});

describe('gallery route guard', () => {
  const globals = globalThis as unknown as { __DEV__: boolean };
  const original = globals.__DEV__;

  afterEach(() => {
    globals.__DEV__ = original;
    mockRedirects.length = 0;
  });

  it('renders the gallery in development', async () => {
    globals.__DEV__ = true;
    await render(withSafeArea(<GalleryRoute />));

    expect(screen.getByTestId('style-gallery')).toBeTruthy();
    expect(mockRedirects).toEqual([]);
  });

  it('redirects to Today and renders nothing in a release build', async () => {
    globals.__DEV__ = false;
    await render(withSafeArea(<GalleryRoute />));

    expect(screen.queryByTestId('style-gallery')).toBeNull();
    expect(mockRedirects).toEqual(['/today']);
  });
});

describe('gallery source', () => {
  it('contains no colour literals', () => {
    for (const file of GALLERY_FILES) {
      const source = fs.readFileSync(path.join(ROOT, file), 'utf8');
      expect({ file, literal: source.match(/#[0-9a-fA-F]{3,8}\b|rgba?\(/)?.[0] ?? null }).toEqual({
        file,
        literal: null,
      });
    }
  });

  it('uses no banned phrase in its sample copy', () => {
    const banned = getContent().banned_copy;
    const copy = allStrings(galleryStrings).join('\n').toLowerCase();

    expect(banned.length).toBeGreaterThan(0);
    for (const phrase of banned) {
      const pattern = new RegExp(`\\b${phrase.toLowerCase().replace(/\s+/g, '\\s+')}`);
      expect({ phrase, found: pattern.test(copy) }).toEqual({ phrase, found: false });
    }
  });

  it('is only linked from behind a development check', () => {
    const offenders: string[] = [];
    const walk = (dir: string) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) walk(full);
        else if (/\.tsx?$/.test(entry.name)) {
          const source = fs.readFileSync(full, 'utf8');
          if (source.includes('/dev/gallery') && !source.includes('__DEV__')) offenders.push(full);
        }
      }
    };
    walk(path.join(ROOT, 'src'));

    expect(offenders).toEqual([]);
  });
});
