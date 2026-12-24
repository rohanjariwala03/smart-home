/**
 * Below are the colors that are used in the app. The colors are defined in the light and dark mode.
 * There are many other ways to style your app. For example, [Nativewind](https://www.nativewind.dev/), [Tamagui](https://tamagui.dev/), [unistyles](https://reactnativeunistyles.vercel.app), etc.
 */

import '@/global.css';

import { Platform } from 'react-native';

export const Colors = {
  light: {
    text: '#000000',
    // Warm off-white, so white cards (with a soft shadow, see SOFT_SHADOW) sit on it gently.
    background: '#F4F2EE',
    backgroundElement: '#FFFFFF',
    backgroundSelected: '#ECE9E3',
    textSecondary: '#6C6C70',
    tint: '#B47A0A', // Kestrel gold, darker so it reads on white
  },
  dark: {
    text: '#FFFFFF',
    background: '#000000',
    backgroundElement: '#1C1C1E',
    backgroundSelected: '#2C2C2E',
    textSecondary: '#8E8E93',
    tint: '#E8B44A', // Kestrel gold, from the app icon
  },
} as const;

/** Light theme only: cards and tiles float a little instead of sitting flat. Dark relies on its hairline edges. */
export const SOFT_SHADOW = '0px 2px 10px rgba(70, 50, 20, 0.07)';

export type ThemeColor = keyof typeof Colors.light & keyof typeof Colors.dark;

export const Fonts = Platform.select({
  ios: {
    /** iOS `UIFontDescriptorSystemDesignDefault` */
    sans: 'system-ui',
    /** iOS `UIFontDescriptorSystemDesignSerif` */
    serif: 'ui-serif',
    /** iOS `UIFontDescriptorSystemDesignRounded` */
    rounded: 'ui-rounded',
    /** iOS `UIFontDescriptorSystemDesignMonospaced` */
    mono: 'ui-monospace',
  },
  default: {
    sans: 'normal',
    serif: 'serif',
    rounded: 'normal',
    mono: 'monospace',
  },
  web: {
    sans: 'var(--font-display)',
    serif: 'var(--font-serif)',
    rounded: 'var(--font-rounded)',
    mono: 'var(--font-mono)',
  },
});

export const Spacing = {
  half: 2,
  one: 4,
  two: 8,
  three: 16,
  four: 24,
  five: 32,
  six: 64,
} as const;

/** What Kestrel runs on, for wording: "this Mac" or "this PC" in the desktop app (the web build in Electron), else "this phone". */
export const DEVICE =
  Platform.OS !== 'web' ? 'phone' : (globalThis as { kestrel?: { platform?: string } }).kestrel?.platform === 'win32' ? 'PC' : 'Mac';

export const BottomTabInset = Platform.select({ ios: 50, android: 80 }) ?? 0;
export const MaxContentWidth = 800;
