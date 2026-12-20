import * as SecureStore from 'expo-secure-store';
import { useEffect, useState } from 'react';

// Small settings kept on the device (as JSON in SecureStore), shared live between every screen that reads them.
const values = new Map<string, unknown>();
const listeners = new Map<string, Set<(v: unknown) => void>>();
const loads = new Map<string, Promise<void>>();

function load(key: string) {
  if (!loads.has(key))
    loads.set(
      key,
      SecureStore.getItemAsync(key).then(
        (v) => void (v != null && values.set(key, JSON.parse(v))),
        () => undefined,
      ),
    );
  return loads.get(key)!;
}

/** A setting saved on this device: its value (`fallback` until set) and a setter every reader hears. */
export function useSaved<T>(key: string, fallback: T) {
  const [value, setValue] = useState<T>(() => (values.has(key) ? (values.get(key) as T) : fallback));
  useEffect(() => {
    const set = listeners.get(key) ?? new Set();
    listeners.set(key, set);
    const hear = (v: unknown) => setValue(v as T);
    set.add(hear);
    load(key).then(() => values.has(key) && hear(values.get(key)));
    return () => void set.delete(hear);
  }, [key]);
  const save = (next: T) => {
    values.set(key, next);
    listeners.get(key)?.forEach((l) => l(next));
    SecureStore.setItemAsync(key, JSON.stringify(next)).catch(() => undefined);
  };
  return [value, save] as const;
}
