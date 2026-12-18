import * as SecureStore from 'expo-secure-store';
import { useEffect, useState } from 'react';
import { Appearance } from 'react-native';

// Light, dark or whatever the iPhone is set to (System), kept on this phone. Appearance.setColorScheme also turns
// native sheets, pickers and the keyboard. The Wall, camera views and the thermostat card stay dark by design.
export type Look = 'system' | 'light' | 'dark';
const KEY = 'appearance';
let look: Look = 'system';
const listeners = new Set<(v: Look) => void>();
const apply = (v: Look) => Appearance.setColorScheme(v === 'system' ? 'unspecified' : v);
const loaded = SecureStore.getItemAsync(KEY).then((v) => {
  if (v === 'light' || v === 'dark') look = v;
  apply(look);
  return look;
});

export function setLook(next: Look) {
  look = next;
  apply(next);
  listeners.forEach((l) => l(next));
  SecureStore.setItemAsync(KEY, next);
}

export function useLook() {
  const [value, setValue] = useState(look);
  useEffect(() => {
    listeners.add(setValue);
    loaded.then(() => setValue(look));
    return () => void listeners.delete(setValue);
  }, []);
  return value;
}
