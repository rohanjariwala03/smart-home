import Constants from 'expo-constants';
import { File, Paths } from 'expo-file-system';
import * as Notifications from 'expo-notifications';
import * as SecureStore from 'expo-secure-store';
import {
  callService,
  createConnection,
  createLongLivedTokenAuth,
  ERR_INVALID_AUTH,
  subscribeEntities,
  type Connection,
  type HassEntities,
  type HassEntity,
} from 'home-assistant-js-websocket';
import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Alert, AppState, Platform } from 'react-native';

import { pickAddress } from '@/pick-address';
import { noteResult } from '@/review';
import { reloadWidgets } from '../modules/ha-discovery';
import { DEMO_CREDS, DEMO_REGISTRY, demoCall, demoEntities, setDemo, useDemo } from '@/demo';

// home-assistant-js-websocket handles the auth handshake, request ids,
// reconnect with backoff and re-subscribing after a reconnect.

/** `remote`: an optional second address for away from home (e.g. Nabu Casa); `url` is tried first. */
export type Creds = { url: string; token: string; remote?: string };

export type Status = 'loading' | 'no-config' | 'connecting' | 'ready' | 'disconnected' | 'error';

type HA = {
  /** `url` is the address in use right now: the home one, or the away one when home isn't reachable. */
  creds: Creds | null;
  /** The addresses as saved in Settings. */
  saved: Creds | null;
  /** True while connected through the away address. */
  away: boolean;
  conn: Connection | null;
  status: Status;
  error?: string;
  entities: HassEntities;
  /** entity_id → area name, from HA's registries. Empty if the user may not read them. */
  areas: Record<string, string>;
  /** entity_id → the physical device it belongs to (same source as areas). */
  devices: Record<string, Device>;
  save: (creds: Creds) => Promise<void>;
  /**
   * Forget this Home Assistant on this phone, its widgets and the watch; alerts to this phone stop. With
   * `keepAlerts` (leaving one of several homes) push stays registered: the phone's one token serves every home.
   */
  signOut: (keepAlerts?: boolean) => Promise<void>;
  /** Re-read rooms and devices, e.g. after renaming or moving one. */
  reloadRegistry: () => void;
  /** Resolves false if HA refused (the user has already been told). */
  call: (domain: string, service: string, data: object) => Promise<boolean>;
};

const KEY = 'ha-creds';

// Copy of the creds for the home-screen widget (targets/widget/Widget.swift reads it).
// Shared keychain group, readable after first unlock so the widget can refresh while locked.
const ios = Constants.expoConfig?.ios;
export const SHARED_KEYCHAIN = {
  accessGroup: `${ios?.appleTeamId}.${ios?.bundleIdentifier}.shared`,
  keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK,
};
const shareWithWidget = (creds: Creds) =>
  SecureStore.setItemAsync('ha-widget', JSON.stringify(creds), SHARED_KEYCHAIN).catch(() => {});

type Area = { area_id: string; name: string };
export type Device = {
  id: string;
  area_id: string | null;
  name: string | null;
  name_by_user: string | null;
  manufacturer: string | null;
  model: string | null;
};
type Entity = { entity_id: string; device_id: string | null; area_id: string | null };

// An entity's own area wins over its device's area.
async function loadRegistry(conn: Connection) {
  const [areas, devices, ents] = await Promise.all([
    conn.sendMessagePromise<Area[]>({ type: 'config/area_registry/list' }),
    conn.sendMessagePromise<Device[]>({ type: 'config/device_registry/list' }),
    conn.sendMessagePromise<Entity[]>({ type: 'config/entity_registry/list' }),
  ]);
  const areaName = Object.fromEntries(areas.map((x) => [x.area_id, x.name]));
  const byId = Object.fromEntries(devices.map((x) => [x.id, x]));
  return {
    areas: Object.fromEntries(
      ents.flatMap((x) => {
        const area = x.area_id ?? (x.device_id ? byId[x.device_id]?.area_id : null);
        return area && areaName[area] ? [[x.entity_id, areaName[area]]] : [];
      }),
    ),
    devices: Object.fromEntries(
      ents.flatMap((x) => (x.device_id && byId[x.device_id] ? [[x.entity_id, byId[x.device_id]]] : [])),
    ),
  };
}

const EMPTY = { areas: {}, devices: {} };

// The home as it was when the app last went to the background, so the next launch shows it at once instead of an
// empty screen while connecting. In Caches: not in iCloud backups (camera pictures' URLs carry access tokens), and
// iOS may clear it, which only costs one slow launch.
const LAST = new File(Paths.cache, 'last-home.json');
type Last = { url: string; entities: HassEntities; registry: typeof EMPTY };
const forget = () => {
  try {
    if (LAST.exists) LAST.delete();
  } catch {}
};

const Ctx = createContext<HA | null>(null);

export function useHA() {
  const ha = useContext(Ctx);
  if (!ha) throw new Error('useHA outside HAProvider');
  return ha;
}

export function HAProvider({ children }: { children: ReactNode }) {
  const [creds, setCreds] = useState<Creds | null | undefined>(undefined);
  const [active, setActive] = useState<string>();
  const [conn, setConn] = useState<Connection | null>(null);
  const [live, setLive] = useState<'ready' | 'disconnected' | 'error'>('ready');
  const [error, setError] = useState<string>();
  const [attempt, setAttempt] = useState(0); // bumped to try connecting again after a failure
  const [entities, setEntities] = useState<HassEntities>({});
  const [registry, setRegistry] = useState<{ areas: Record<string, string>; devices: Record<string, Device> }>(
    EMPTY,
  );

  const demo = useDemo();
  const [demoState, setDemoState] = useState(demoEntities);

  const status: Status =
    creds === undefined || demo === undefined ? 'loading'
    : demo ? 'ready'
    : creds === null ? 'no-config'
    : error ? 'error'
    : !conn ? 'connecting'
    : live;

  useEffect(() => {
    SecureStore.getItemAsync(KEY).then(async (v) => {
      const saved: Creds | null = v ? JSON.parse(v) : null;
      if (saved) {
        shareWithWidget(saved);
        // Before setCreds, so the first screen already has it; the live states replace it as soon as they arrive.
        const last: Last | undefined = await LAST.text().then(JSON.parse, () => undefined);
        if (last?.url === saved.url) {
          setEntities((now) => (Object.keys(now).length ? now : last.entities));
          setRegistry((now) => (Object.keys(now.devices).length ? now : last.registry));
        }
      }
      setCreds(saved);
    });
  }, []);

  // Saved when the app leaves the foreground (also on the way to being swiped away), not on every state change.
  const latest = useRef<Last | null>(null);
  useEffect(() => {
    latest.current = creds && demo === false && Object.keys(entities).length ? { url: creds.url, entities, registry } : null;
  }, [creds, demo, entities, registry]);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (st) => {
      if (st === 'active') return;
      reloadWidgets(); // so they show what was just switched here, not wait for their 15-minute refresh
      if (!latest.current) return;
      try {
        LAST.write(JSON.stringify(latest.current));
      } catch {}
    });
    return () => sub.remove();
  }, []);

  useEffect(() => {
    if (!creds || demo !== false) return;
    let cancelled = false;
    let c: Connection | undefined;
    let unsub: (() => void) | undefined;

    let reconnect: ReturnType<typeof setTimeout> | undefined;
    let registryTimer: ReturnType<typeof setTimeout> | undefined;
    let foreground: { remove: () => void } | undefined;
    const { remote } = creds;
    const open = (url: string, retries: number) =>
      createConnection({ auth: createLongLivedTokenAuth(url, creds.token), setupRetry: retries });
    const pick = pickAddress(open, creds.url, remote, (err) => err === ERR_INVALID_AUTH);

    pick.then(
      ([connection, url]) => {
        if (cancelled) return connection.close();
        c = connection;
        setActive(url);
        shareWithWidget({ ...creds, url }); // the widget tries whichever address worked last first
        if (remote) {
          // Left home (or came back): the address in use stops answering, so pick again instead of retrying it.
          connection.addEventListener('disconnected', () => {
            clearTimeout(reconnect);
            reconnect = setTimeout(() => setAttempt((n) => n + 1), 5000);
          });
          connection.addEventListener('ready', () => clearTimeout(reconnect));
          // Back from the background on the away address: if home answers now, switch to it.
          if (url === remote)
            foreground = AppState.addEventListener('change', (st) => {
              if (st !== 'active') return;
              const ctl = new AbortController();
              const t = setTimeout(() => ctl.abort(), 2000);
              fetch(`${creds.url}/api/`, { headers: { Authorization: `Bearer ${creds.token}` }, signal: ctl.signal })
                .then((r) => r.ok && setAttempt((n) => n + 1), () => {})
                .finally(() => clearTimeout(t));
            });
        }
        const refreshAreas = () => loadRegistry(connection).then(setRegistry, () => {});
        refreshAreas();
        // Rooms, names and new devices edited in Home Assistant while the app is open. Edits come in bursts, so wait
        // a second. HA lets non-admin users subscribe to these three, and the library resubscribes after a reconnect.
        const later = () => {
          clearTimeout(registryTimer);
          registryTimer = setTimeout(refreshAreas, 1000);
        };
        for (const type of ['area_registry_updated', 'device_registry_updated', 'entity_registry_updated'])
          connection.subscribeEvents(later, type).catch(() => {});
        connection.addEventListener('ready', () => {
          setLive('ready');
          refreshAreas();
        });
        connection.addEventListener('disconnected', () => setLive('disconnected'));
        connection.addEventListener('reconnect-error', () => setLive('error'));
        unsub = subscribeEntities(connection, (all) => setEntities(all));
        setError(undefined);
        setLive('ready');
        setConn(connection);
      },
      (err) => {
        if (!cancelled) setError(err === ERR_INVALID_AUTH ? 'Invalid token' : `Cannot reach ${creds.url}${remote ? ` or ${remote}` : ''}`);
      },
    );

    return () => {
      cancelled = true;
      clearTimeout(reconnect);
      clearTimeout(registryTimer);
      foreground?.remove();
      unsub?.();
      c?.close();
      // Picking again (or signing out): nothing is sent on the closed connection, and the app shows Connecting.
      if (c) setConn(null);
    };
  }, [creds, attempt, demo]);

  // HA on a sleeping or away Mac can't be reached: keep trying every 15 s, and right away when the app comes back
  // to the foreground, so the app reconnects by itself once the hub is back. A wrong token isn't retried.
  const unreachable = !!error && error !== 'Invalid token';
  useEffect(() => {
    if (!unreachable) return;
    const retry = () => setAttempt((n) => n + 1); // the error (and the offline card) stays until a try succeeds
    const timer = setInterval(retry, 15_000);
    const sub = AppState.addEventListener('change', (s) => s === 'active' && retry());
    return () => {
      clearInterval(timer);
      sub.remove();
    };
  }, [unreachable]);

  const save = async (next: Creds) => {
    setDemo(false); // signing in to a real Home Assistant leaves the demo house
    await SecureStore.setItemAsync(KEY, JSON.stringify(next));
    shareWithWidget(next);
    if (next.url !== creds?.url) forget();
    setConn(null);
    setError(undefined);
    setEntities({});
    setRegistry(EMPTY);
    setActive(undefined);
    setCreds(next);
  };

  const signOut = async (keepAlerts = false) => {
    await SecureStore.deleteItemAsync(KEY);
    forget();
    await SecureStore.deleteItemAsync('ha-widget', SHARED_KEYCHAIN).catch(() => {}); // the watch hears of it via WatchSync
    // Apple then refuses this phone's push token, so Home Assistant drops it; signing in again registers a new one.
    if (!keepAlerts && Platform.OS !== 'web') Notifications.unregisterForNotificationsAsync().catch(() => {});
    setConn(null);
    setError(undefined);
    setEntities({});
    setRegistry(EMPTY);
    setActive(undefined);
    setCreds(null);
  };

  // Entity state only changes when HA reports it; switches show the pending position meanwhile (src/optimistic.ts).
  const call = async (domain: string, service: string, data: object) => {
    if (!conn) return false;
    return callService(conn, domain, service, data).then(
      () => {
        noteResult(true);
        return true;
      },
      (e) => {
        noteResult(false);
        Alert.alert('Command failed', e?.message ?? String(e));
        return false;
      },
    );
  };

  // One object per address change: effects all over the app depend on `creds`.
  const inUse = useMemo(() => (creds ? { ...creds, url: active ?? creds.url } : null), [creds, active]);

  const value: HA = demo
    ? {
        creds: DEMO_CREDS,
        saved: DEMO_CREDS,
        away: false,
        conn: null,
        status,
        entities: demoState,
        ...DEMO_REGISTRY,
        save,
        signOut,
        call: async (domain, service, data) => {
          setDemoState((all) => demoCall(all, domain, service, data as Record<string, unknown>));
          return true;
        },
        reloadRegistry: () => {},
      }
    : {
        creds: inUse,
        saved: creds ?? null,
        away: !!active && active !== creds?.url,
        conn,
        status,
        error,
        entities,
        ...registry,
        save,
        signOut,
        call,
        reloadRegistry: () => conn && loadRegistry(conn).then(setRegistry, () => {}),
      };

  return (
    <Ctx.Provider value={value}>
      {children}
    </Ctx.Provider>
  );
}

export const byDomain = (entities: HassEntities, ...domains: string[]) =>
  Object.values(entities)
    .filter((e) => domains.includes(e.entity_id.split('.')[0]))
    .sort((a, b) => name(a).localeCompare(name(b)));

/** Scenes and scripts to offer, without the Halloween automation's "lights as they were" snapshot. */
export const scenesOf = (entities: HassEntities) => byDomain(entities, 'scene', 'script').filter((e) => e.entity_id !== 'scene.halloween_before');

/**
 * Every camera people would recognise: Local Camera Vision's snapshot cameras and any other Home Assistant camera
 * (Frigate, UniFi, Reolink…), but not Local Camera Vision's live-view twins.
 */
/**
 * Cameras to show: not Local Camera Vision's live-view and proxy helpers. With `registry`, a camera from Home
 * Assistant's own Blink integration is left out when Local Camera Vision has the Blink cameras too (it'd show twice).
 */
export const camerasOf = (entities: HassEntities, registry?: Record<string, Device>) => {
  const all = byDomain(entities, 'camera').filter((e) => !e.attributes.proxy_slug && !e.entity_id.endsWith('_live_view'));
  if (!registry || !all.some((e) => e.attributes.snapshot_of)) return all;
  return all.filter((e) => e.attributes.snapshot_of || registry[e.entity_id]?.manufacturer !== 'Blink');
};

export const name = (e: HassEntity) => e.attributes.friendly_name ?? e.entity_id;

export const unavailable = (e?: HassEntity) => !e || e.state === 'unavailable' || e.state === 'unknown';

export const deviceName = (d?: Device) => d?.name_by_user ?? d?.name ?? undefined;

/** Alexa Media Player's Echos: speakers with no real power switch (they always carry `last_called`). */
export const isEcho = (e: HassEntity) => e.entity_id.startsWith('media_player.') && 'last_called' in e.attributes;

/** TVs and speakers. A TV added twice (Cast plus its own integration) shows once, as the one that says it's a TV:
 * that one can wake it. The Alexa phone app ("This Device") isn't a speaker. */
export function players(entities: HassEntities, devices: Record<string, Device>) {
  const best = new Map<string, HassEntity>();
  for (const e of byDomain(entities, 'media_player')) {
    if (devices[e.entity_id]?.model?.startsWith('Alexa Mobile')) continue;
    if (!isEcho(e) && !((e.attributes.supported_features ?? 0) & 128)) continue; // 128 = TURN_ON
    const key = deviceName(devices[e.entity_id]) ?? e.entity_id;
    const had = best.get(key);
    if (!had || (e.attributes.device_class === 'tv' && had.attributes.device_class !== 'tv')) best.set(key, e);
  }
  return [...best.values()];
}

export const playerOn = (e: HassEntity) => !['off', 'standby', 'unavailable', 'unknown'].includes(e.state);

/**
 * Lights and switches people control. A switch on a camera, speaker, TV, light or fan is one of its settings (Blink's
 * motion detection, an Echo's Do Not Disturb, a Govee light's music mode), not a device of its own.
 */
/** Devices with a main entity (camera, speaker/TV, light, fan, thermostat): their switches are settings, not devices. */
export const parentDevices = (entities: HassEntities, devices: Record<string, Device>) =>
  new Set(Object.keys(entities).flatMap((id) => (/^(camera|media_player|light|fan|climate)\./.test(id) && devices[id] ? [devices[id].id] : [])));

export function switchables(entities: HassEntities, devices: Record<string, Device>) {
  const parent = parentDevices(entities, devices);
  return byDomain(entities, 'light', 'switch', 'fan', 'input_boolean').filter(
    (e) =>
      !e.entity_id.endsWith('_motion_detection') && // in case the registry isn't readable
      !(e.entity_id.startsWith('switch.') && parent.has(devices[e.entity_id]?.id)),
  );
}
