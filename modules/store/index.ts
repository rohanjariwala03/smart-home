import { requireOptionalNativeModule } from 'expo';
import type { EventSubscription } from 'expo-modules-core';

export type Plan = { id: string; price: string; title: string; period: 'month' | 'year'; trial: boolean };

type Native = {
  products(ids: string[]): Promise<Plan[]>;
  buy(id: string): Promise<boolean>;
  active(): Promise<string[]>;
  restore(): Promise<void>;
  manage(): Promise<void>;
  addListener(event: 'change', listener: () => void): EventSubscription;
};

/** StoreKit, on iOS only; null elsewhere. */
export const store = requireOptionalNativeModule<Native>('Store');
