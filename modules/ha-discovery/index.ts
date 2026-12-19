import { requireOptionalNativeModule } from 'expo';

export type FoundHA = { name: string; url: string; version: string };

const native = requireOptionalNativeModule<{
  find(seconds: number): Promise<FoundHA[]>;
  localNetworkDenied(host: string, port: number): Promise<boolean>;
}>('HaDiscovery');

/** Home Assistant servers announcing themselves on this Wi-Fi (Bonjour), with the address each one gives. */
export const findHomeAssistant = (seconds = 3): Promise<FoundHA[]> => native?.find(seconds) ?? Promise.resolve([]);

/** Whether iOS is blocking Kestrel from the home network, where `url` is. False when it can't tell (or isn't iOS). */
export function localNetworkDenied(url: string): Promise<boolean> {
  try {
    const { hostname, port, protocol } = new URL(url);
    return native?.localNetworkDenied(hostname, Number(port) || (protocol === 'https:' ? 443 : 80)) ?? Promise.resolve(false);
  } catch {
    return Promise.resolve(false);
  }
}
