import * as SecureStore from 'expo-secure-store';
import { useEffect, useSyncExternalStore } from 'react';

import type { Creds } from '@/ha';

// Pro: more than one Home Assistant. The one in use is the normal sign-in (ha.tsx); the others wait here.
export type Home = { name: string; creds: Creds };

const KEY = 'ha-homes';
let homes: Home[] = [];
let loaded = false;
const listeners = new Set<() => void>();
const subscribe = (l: () => void) => (listeners.add(l), () => listeners.delete(l));

const set = (next: Home[]) => {
  homes = next;
  listeners.forEach((l) => l());
  return SecureStore.setItemAsync(KEY, JSON.stringify(next));
};

/** The homes not in use right now. */
export function useHomes() {
  const list = useSyncExternalStore(subscribe, () => homes);
  useEffect(() => {
    if (loaded) return;
    loaded = true;
    SecureStore.getItemAsync(KEY).then((v) => void (v && set(JSON.parse(v))), () => {});
  }, []);
  return list;
}

/** Puts the home in use away (as `name`) and takes `next` out, if any. Same address twice is kept once. */
export const park = (current: Home | null, next?: Home) =>
  set([...(current ? [current] : []), ...homes.filter((h) => h.creds.url !== current?.creds.url && h.creds.url !== next?.creds.url)]);

export const removeHome = (url: string) => set(homes.filter((h) => h.creds.url !== url));
