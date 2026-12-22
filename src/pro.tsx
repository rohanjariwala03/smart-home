import { useEffect, useSyncExternalStore } from 'react';
import * as SecureStore from 'expo-secure-store';
import { AppState, Platform } from 'react-native';

import { store, type Plan } from '../modules/store';

// Kestrel Pro: one auto-renewing subscription (monthly or yearly, same group, 7-day free trial).
export const PLANS = ['com.rohanjariwala.kestrel.pro.yearly', 'com.rohanjariwala.kestrel.pro.monthly'];

/** What's free before Pro: people the cameras recognize. */
export const FREE_FACES = 3;

// Pro isn't on sale yet (no Paid Apps Agreement), so everyone gets it. Set true to sell it again.
export const SELLING = false;

// Kestrel for Mac comes two ways (mac/main.cjs says which): from the Mac App Store, where Pro isn't offered (Apple
// wouldn't allow a key), and from the website, where Pro is a Gumroad license key.
const mac = (globalThis as { kestrel?: { mas: boolean } }).kestrel;
export const KEYED = !!mac && !mac.mas;
export const GUMROAD = 'https://rohanjariwala.gumroad.com/l/kestrel-pro';
const GUMROAD_PRODUCT_ID = 'PgbBg7rL8zmqdXiKIknoWA=='; // Gumroad › Kestrel Pro › Content › License key
const KEY = 'kestrel-pro-key';

/** Whether this build can sell Pro. Where it can't, Pro's buttons are hidden rather than opening a paywall. */
export const SOLD_HERE = Platform.OS === 'ios' ? SELLING && !!store : KEYED;

type State = { pro: boolean; plans: Plan[]; why?: string };

// ponytail: Android is a sideloaded APK with no store to bill through, so it gets everything (as does a plain browser,
// which is only ever dev). Add Google Play Billing if Kestrel ever ships on the Play Store.
let state: State = { pro: Platform.OS === 'ios' ? !SELLING || !store : !mac, plans: [] };
const listeners = new Set<() => void>();
const set = (next: Partial<State>) => {
  state = { ...state, ...next };
  listeners.forEach((l) => l());
};
const subscribe = (l: () => void) => (listeners.add(l), () => listeners.delete(l));

export async function refreshPro() {
  if (!store || !SELLING) return;
  const owned = await store.active().catch(() => [] as string[]);
  set({ pro: owned.some((id) => PLANS.includes(id)) });
}

if (store && SELLING) {
  void refreshPro();
  store.addListener('change', () => void refreshPro());
  AppState.addEventListener('change', (s) => s === 'active' && void refreshPro());
}

type Verified = { success: boolean; purchase?: { refunded?: boolean; chargebacked?: boolean; disputed?: boolean } };
const verify = (key: string, count: boolean): Promise<Verified> =>
  // Gumroad's public endpoint (no API key). The Mac app's window allows cross-origin calls (mac/main.cjs).
  fetch('https://api.gumroad.com/v2/licenses/verify', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ product_id: GUMROAD_PRODUCT_ID, license_key: key, increment_uses_count: String(count) }).toString(),
  }).then((r) => r.json());
const good = (v: Verified) => v.success && !v.purchase?.refunded && !v.purchase?.chargebacked && !v.purchase?.disputed;

if (KEYED)
  SecureStore.getItemAsync(KEY).then(async (key) => {
    if (!key) return;
    set({ pro: true });
    // Checked again once a launch. Only Gumroad saying no (refunded, disputed, key disabled) takes Pro away; being
    // offline doesn't.
    const v = await verify(key, false).catch(() => null);
    if (v && !good(v)) await forgetKey();
  });

/** Turns Pro on with a Gumroad license key; false if Gumroad doesn't know it. Throws when Gumroad can't be reached. */
export async function activate(key: string) {
  const k = key.trim();
  if (!good(await verify(k, true))) return false;
  await SecureStore.setItemAsync(KEY, k);
  set({ pro: true });
  return true;
}

/** Takes the key off this Mac (to move it to another one). */
export async function forgetKey() {
  await SecureStore.deleteItemAsync(KEY);
  set({ pro: false });
}

/** Whether this Apple ID has Kestrel Pro, and the paywall's state. */
export function usePro() {
  const s = useSyncExternalStore(subscribe, () => state);
  useEffect(() => {
    if (store && s.why !== undefined && !s.plans.length)
      store.products(PLANS).then((plans) => set({ plans: PLANS.flatMap((id) => plans.filter((p) => p.id === id)) }), () => {});
  }, [s.why, s.plans.length]);
  return s;
}

/** Opens the paywall (on the website Mac app, the license key sheet); `why` is the line on top ("Recognize more than 3 people"). */
export const showPro = (why = '') => SOLD_HERE && set({ why });
export const hidePro = () => set({ why: undefined });

/** Buys a plan; true when Pro is now active. */
export async function buy(id: string) {
  const paid = await store!.buy(id);
  await refreshPro();
  return paid && state.pro;
}

export async function restore() {
  await store!.restore();
  await refreshPro();
  return state.pro;
}

export const manage = () => store?.manage();
