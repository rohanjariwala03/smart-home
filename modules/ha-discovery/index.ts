import { requireOptionalNativeModule } from 'expo';

export type FoundHA = { name: string; url: string; version: string };
/** Apple Weather, shaped like Home Assistant's weather entity (state, attributes) and its forecasts. */
export type AppleWeather = {
  state: string;
  updated: string;
  attributes: Record<string, number | string>;
  hourly: Record<string, number | string>[];
  daily: Record<string, number | string>[];
  legal: string;
  markDark: string;
  markLight: string;
};

const native = requireOptionalNativeModule<{
  find(seconds: number): Promise<FoundHA[]>;
  localNetworkDenied(host: string, port: number): Promise<boolean>;
  weather(lat: number, lon: number, imperial: boolean): Promise<AppleWeather>;
  reloadWidgets?(): void;
}>('HaDiscovery');

/** Home Assistant servers announcing themselves on this Wi-Fi (Bonjour), with the address each one gives. */
export const findHomeAssistant = (seconds = 3): Promise<FoundHA[]> => native?.find(seconds) ?? guess(seconds);

// No Bonjour here (Mac app, Android): try the name Home Assistant OS, Green and Yellow answer to, on its usual port
// and on port 80 (some installs serve there).
// ponytail: finds only homeassistant.local; Home Assistant on another host's name is typed in.
const GUESSES = ['http://homeassistant.local:8123', 'http://homeassistant.local'];
async function guess(seconds: number): Promise<FoundHA[]> {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), seconds * 1000);
  const tryOne = async (url: string): Promise<FoundHA[]> => {
    try {
      const r = await fetch(`${url}/manifest.json`, { signal: ctl.signal });
      const app = r.ok ? ((await r.json()) as { name?: string }) : undefined;
      return app?.name ? [{ name: app.name, url, version: '' }] : [];
    } catch {
      return [];
    }
  };
  try {
    return (await Promise.all(GUESSES.map(tryOne))).flat();
  } finally {
    clearTimeout(t);
  }
}

/** Whether iOS is blocking Kestrel from the home network, where `url` is. False when it can't tell (or isn't iOS). */
export function localNetworkDenied(url: string): Promise<boolean> {
  try {
    const { hostname, port, protocol } = new URL(url);
    return native?.localNetworkDenied(hostname, Number(port) || (protocol === 'https:' ? 443 : 80)) ?? Promise.resolve(false);
  } catch {
    return Promise.resolve(false);
  }
}

/** Apple Weather for a place, or undefined where WeatherKit isn't available (Android, Mac app, older builds). */
export const appleWeather = (lat: number, lon: number, imperial: boolean): Promise<AppleWeather> | undefined =>
  native?.weather?.(lat, lon, imperial);

/** Home-screen widgets and Control Center controls fetch their states again now. Does nothing off iOS. */
export const reloadWidgets = () => native?.reloadWidgets?.();
