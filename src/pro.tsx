import { useEffect, useSyncExternalStore } from 'react';
import { AppState, Platform } from 'react-native';

import { store, type Plan } from '../modules/store';

// Kestrel Pro: one auto-renewing subscription (monthly or yearly, same group, 7-day free trial).
export const PLANS = ['com.rohanjariwala.kestrel.pro.yearly', 'com.rohanjariwala.kestrel.pro.monthly'];

/** What's free before Pro: people the cameras recognize. */
export const FREE_FACES = 3;

// Pro isn't on sale yet (no Paid Apps Agreement), so everyone gets it. Set true to sell it again.
export const SELLING = false;

type State = { pro: boolean; plans: Plan[]; why?: string };

// ponytail: Pro is iOS-only. Android is a sideloaded APK with no store to bill through, and the Mac app is paid
// up front, so both get everything. Add Google Play Billing if Kestrel ever ships on the Play Store.
let state: State = { pro: !SELLING || Platform.OS !== 'ios' || !store, plans: [] };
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

/** Whether this Apple ID has Kestrel Pro, and the paywall's state. */
export function usePro() {
  const s = useSyncExternalStore(subscribe, () => state);
  useEffect(() => {
    if (store && s.why !== undefined && !s.plans.length)
      store.products(PLANS).then((plans) => set({ plans: PLANS.flatMap((id) => plans.filter((p) => p.id === id)) }), () => {});
  }, [s.why, s.plans.length]);
  return s;
}

/** Opens the paywall; `why` is the line on top ("Recognize more than 3 people"). */
export const showPro = (why = '') => SELLING && set({ why });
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
