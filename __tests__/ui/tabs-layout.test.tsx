import { render } from '@testing-library/react-native';
import fs from 'node:fs';
import path from 'node:path';
import type { ReactNode } from 'react';

import '@/i18n';
import TabsLayout from '@/app/(tabs)/_layout';
import { TAB_ROUTES } from '@/ui/navigation/RouterTabBar';

type ScreenRecord = { name: string; title?: string };

const mockScreens: ScreenRecord[] = [];
const mockTabBars: unknown[] = [];

// The real Tabs needs a navigation container. The stand-in records what the
// layout declares, which is what this test is about.
jest.mock('expo-router', () => {
  const Screen = ({ name, options }: { name: string; options?: { title?: string } }) => {
    mockScreens.push({ name, title: options?.title });
    return null;
  };
  const Tabs = ({ children, tabBar }: { children?: ReactNode; tabBar?: unknown }) => {
    mockTabBars.push(tabBar);
    return children;
  };
  Tabs.Screen = Screen;
  return { Tabs };
});

const EXPECTED = ['today', 'progress', 'calm', 'learn'];
const APP_DIR = path.resolve(__dirname, '../../src/app');
const TABS_DIR = path.join(APP_DIR, '(tabs)');

describe('tabs layout', () => {
  beforeEach(() => {
    mockScreens.length = 0;
    mockTabBars.length = 0;
  });

  it('declares exactly Today, Progress, Calm, Learn in order', async () => {
    await render(<TabsLayout />);
    expect(mockScreens.map((screen) => screen.name)).toEqual(EXPECTED);
    expect(mockScreens.map((screen) => screen.title)).toEqual([
      'Today',
      'Progress',
      'Calm',
      'Learn',
    ]);
  });

  it('uses the custom tab bar, which knows the same four routes', async () => {
    await render(<TabsLayout />);
    expect(typeof mockTabBars[0]).toBe('function');
    expect([...TAB_ROUTES]).toEqual(EXPECTED);
  });

  it('has a stack layout and an index screen for each tab, and no other routes', () => {
    const dirs = fs
      .readdirSync(TABS_DIR, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name)
      .sort();
    expect(dirs).toEqual([...EXPECTED].sort());
    for (const tab of EXPECTED) {
      expect(fs.existsSync(path.join(TABS_DIR, tab, '_layout.tsx'))).toBe(true);
      expect(fs.existsSync(path.join(TABS_DIR, tab, 'index.tsx'))).toBe(true);
    }
  });

  it('keeps Profile as a route outside the tabs', () => {
    expect(fs.existsSync(path.join(APP_DIR, 'profile.tsx'))).toBe(true);
    expect(fs.existsSync(path.join(TABS_DIR, 'profile'))).toBe(false);
  });
});
