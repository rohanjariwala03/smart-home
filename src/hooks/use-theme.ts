/**
 * Learn more about light and dark modes:
 * https://docs.expo.dev/guides/color-schemes/
 */

import { ACCENTS, useAccent } from '@/appearance';
import { Colors, SOFT_SHADOW } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';

export function useTheme() {
  const scheme = useColorScheme();
  const theme = scheme === 'unspecified' ? 'light' : scheme;
  const accent: string = ACCENTS[useAccent()];

  // tint is Kestrel gold unless a Pro accent colour is chosen.
  return { ...Colors[theme], accent, tint: accent || Colors[theme].tint, shadow: theme === 'light' ? SOFT_SHADOW : undefined };
}
