// expo-secure-store for the Mac app. Electron's preload (mac/preload.cjs) keeps values encrypted with the macOS
// Keychain via safeStorage; a plain browser (dev only) falls back to localStorage.
type Vault = { get(k: string): Promise<string | null>; set(k: string, v: string): Promise<void>; del(k: string): Promise<void> };
const vault: Vault = (globalThis as { kestrelVault?: Vault }).kestrelVault ?? {
  get: async (k) => localStorage.getItem(k),
  set: async (k, v) => localStorage.setItem(k, v),
  del: async (k) => localStorage.removeItem(k),
};

export const AFTER_FIRST_UNLOCK = 0;
export const getItemAsync = (key: string, _opts?: unknown) => vault.get(key);
export const setItemAsync = (key: string, value: string, _opts?: unknown) => vault.set(key, value);
export const deleteItemAsync = (key: string, _opts?: unknown) => vault.del(key);
