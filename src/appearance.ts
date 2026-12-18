import * as SecureStore from 'expo-secure-store';
import { useEffect, useState } from 'react';
import { Appearance } from 'react-native';

// Light, dark or whatever the iPhone is set to (System), kept on this phone. Appearance.setColorScheme also turns
// native sheets, pickers and the keyboard. The Wall, camera views and the thermostat card stay dark by design.
export type Look = 'system' | 'light' | 'dark';
const KEY = 'appearance';
let look: Look = 'system';
const listeners = new Set<(v: Look) => void>();
// On Mac (web build) the Electron shell sets the window's theme, and the page follows prefers-color-scheme.
const mac = (globalThis as { kestrel?: { theme(v: Look): void } }).kestrel;
const apply = (v: Look) => (mac ? mac.theme(v) : Appearance.setColorScheme?.(v === 'system' ? 'unspecified' : v));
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
