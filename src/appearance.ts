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

// Pro: an accent colour for selected chips, links, switches and the tab bar. 'default' keeps the plain look.
export const ACCENTS = {
  default: '',
  gold: '#E8B44A',
  copper: '#D08A5C',
  blue: '#0A84FF',
  green: '#30D158',
  teal: '#40C8E0',
  purple: '#B48CFF',
  pink: '#FF6FAE',
  orange: '#FF9F0A',
} as const;
export type Accent = keyof typeof ACCENTS;
const ACCENT = 'accent';
let accent: Accent = 'default';
const accentListeners = new Set<(v: Accent) => void>();
const accentLoaded = SecureStore.getItemAsync(ACCENT).then((v) => {
  if (v && v in ACCENTS) accent = v as Accent;
});

export function setAccent(next: Accent) {
  accent = next;
  accentListeners.forEach((l) => l(next));
  SecureStore.setItemAsync(ACCENT, next);
}

export function useAccent() {
  const [value, setValue] = useState(accent);
  useEffect(() => {
    accentListeners.add(setValue);
    accentLoaded.then(() => setValue(accent));
    return () => void accentListeners.delete(setValue);
  }, []);
  return value;
}
