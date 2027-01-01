import { useColorScheme as useSystem } from 'react-native';

import { useLook } from '@/appearance';

// In a browser Appearance.setColorScheme does nothing, so Settings' Light/Dark choice is applied here instead.
export function useColorScheme() {
  const look = useLook();
  const system = useSystem();
  return look === 'system' ? system : look;
}
