import { Asset } from 'expo-asset';
import * as SecureStore from 'expo-secure-store';
import type { HassEntities, HassEntity } from 'home-assistant-js-websocket';
import { useEffect, useState } from 'react';
import { Platform, Settings } from 'react-native';

import type { Creds, Device } from '@/ha';
import type { TodoItem } from '@/todo';

// Demo mode: a made-up house that lives in memory, for App Review, screenshots, and trying the app without a Home
// Assistant. HAProvider swaps it in for the real connection. Its creds have an empty url, so `creds.url + picture`
// becomes the picture's own address and REST calls can tell they're in the demo (isDemo).

export const DEMO_CREDS: Creds = { url: '', token: '' };
export const isDemo = (creds?: Creds | null) => creds?.url === '';
export const DEMO_ONLY = 'This is the demo house. Connect your Home Assistant in Settings to save changes like this.';
export const DEMO_LIVE = 'Live view needs your own cameras. This is the demo house.';

// On or off, kept on this phone so the demo survives a relaunch.
const KEY = 'demo';
let on: boolean | undefined;
const listeners = new Set<(v: boolean) => void>();
// `xcrun simctl launch <device> <bundle id> -KestrelDemo YES` opens the demo house without tapping (screenshots).
// Launch arguments land in NSUserDefaults, which Settings reads; it isn't saved, so a normal launch is unaffected.
const fromLaunch = Platform.OS === 'ios' && !!Settings.get('KestrelDemo');
// The online demo (scripts/build-demo-site.sh) is a web build that only ever shows the demo house.
export const DEMO_SITE = process.env.EXPO_PUBLIC_DEMO_SITE === '1';
const loaded = SecureStore.getItemAsync(KEY).then((v) => (on = DEMO_SITE || fromLaunch || v === 'on'));

export function setDemo(next: boolean) {
  if (DEMO_SITE) return;
  on = next;
  listeners.forEach((l) => l(next));
  SecureStore.setItemAsync(KEY, next ? 'on' : 'off');
}

/** undefined until the saved setting is read. */
export function useDemo() {
  const [value, setValue] = useState(on);
  useEffect(() => {
    listeners.add(setValue);
    loaded.then(() => setValue(on));
    return () => void listeners.delete(setValue);
  }, []);
  return value;
}

// Camera stills (Unsplash, free licence) ship with the app, so the demo works offline and for App Review. The
// screens add `&t=…` to a picture's address to refresh it, so the address always has a `?`.
const still = (image: number) => {
  const { uri } = Asset.fromModule(image);
  return uri.includes('?') ? uri : `${uri}?demo`;
};

type Spec = [id: string, state: string, room: string | null, attributes: Record<string, unknown>];

// The demo's to-do lists keep their items on the entity (useTodoItems reads them there); the state is what's left.
const day = (offset: number) => {
  const d = new Date(Date.now() + offset * 86_400_000);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
// Local "YYYY-MM-DD HH:MM:SS", as a calendar entity's start_time.
const local = (d: Date) => `${day((d.getTime() - Date.now()) / 86_400_000)} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}:00`;
const inHours = (h: number) => {
  const d = new Date(Date.now() + h * 3600e3);
  d.setMinutes(d.getMinutes() < 30 ? 0 : 30);
  return d;
};
const todo = (list: string, items: [summary: string, done?: boolean, due?: string][]): TodoItem[] =>
  items.map(([summary, done, due], i) => ({ uid: `${list}-${i}`, summary, status: done ? 'completed' : 'needs_action', due }));
const SHOPPING = todo('shopping', [['Milk'], ['Eggs'], ['Coffee beans'], ['Bananas'], ['Dish soap'], ['Bread', true]]);
const CHORES = todo('chores', [
  ['Book the chimney sweep', false, day(-1)],
  ['Take out the recycling', false, day(0)],
  ['Change the furnace filter', false, day(3)],
  ['Clean the gutters', true],
]);
const left = (items: TodoItem[]) => String(items.filter((i) => i.status === 'needs_action').length);

const SPECS: Spec[] = [
  ['light.ceiling_lights', 'on', 'Living Room', { friendly_name: 'Ceiling Lights', brightness: 200, color_mode: 'brightness', supported_color_modes: ['brightness'] }],
  ['light.tv_backlight', 'on', 'Living Room', { friendly_name: 'TV Backlight', brightness: 160, color_mode: 'hs', hs_color: [28, 85], rgb_color: [255, 150, 38], supported_color_modes: ['hs'] }],
  ['light.floor_lamp', 'off', 'Living Room', { friendly_name: 'Floor Lamp', color_mode: null, supported_color_modes: ['brightness'] }],
  ['light.kitchen_pendants', 'on', 'Kitchen', { friendly_name: 'Kitchen Pendants', brightness: 230, color_mode: 'brightness', supported_color_modes: ['brightness'] }],
  ['light.bedroom_lamp', 'off', 'Bedroom', { friendly_name: 'Bedroom Lamp', color_mode: null, supported_color_modes: ['brightness'] }],
  ['switch.coffee_maker', 'off', 'Kitchen', { friendly_name: 'Coffee Maker' }],
  ['fan.bedroom_fan', 'off', 'Bedroom', { friendly_name: 'Bedroom Fan', percentage: 0, percentage_step: 25, supported_features: 49 }],
  ['media_player.living_room_tv', 'playing', 'Living Room', { friendly_name: 'Living Room TV', device_class: 'tv', app_name: 'YouTube', media_title: 'Lo-fi beats to relax to', volume_level: 0.3, supported_features: 16773 }],
  ['vacuum.robot_vacuum', 'docked', 'Kitchen', { friendly_name: 'Robot Vacuum', battery_level: 87, supported_features: 12372 }],
  ['lawn_mower.robot_mower', 'docked', 'Backyard', { friendly_name: 'Robot Mower', battery_level: 100, supported_features: 7 }],
  ['todo.shopping_list', left(SHOPPING), null, { friendly_name: 'Shopping List', supported_features: 15, items: SHOPPING }],
  ['todo.chores', left(CHORES), null, { friendly_name: 'Chores', supported_features: 31, items: CHORES }],
  ['climate.thermostat', 'heat_cool', 'Living Room', { friendly_name: 'Thermostat', hvac_modes: ['off', 'heat', 'cool', 'heat_cool'], hvac_action: 'idle', current_temperature: 22, target_temp_low: 21, target_temp_high: 24, min_temp: 7, max_temp: 35, supported_features: 2 }],
  ['weather.home', 'partlycloudy', null, { friendly_name: 'Home', temperature: 4, temperature_unit: '°C', humidity: 68, wind_speed: 12, wind_speed_unit: 'km/h', wind_bearing: 225 }],
  ['camera.front_door', 'idle', 'Front Door', { friendly_name: 'Front Door', snapshot_of: 'demo_front_door', entity_picture: still(require('@/assets/images/demo/front-door.jpg')) }],
  ['camera.living_room', 'idle', 'Living Room', { friendly_name: 'Living Room', snapshot_of: 'demo_living_room', entity_picture: still(require('@/assets/images/demo/living-room.jpg')) }],
  ['cover.living_room_blinds', 'open', 'Living Room', { friendly_name: 'Living Room Blinds', device_class: 'blind', current_position: 100, supported_features: 15 }],
  ['cover.garage_door', 'closed', 'Garage', { friendly_name: 'Garage Door', device_class: 'garage', supported_features: 11 }],
  ['lock.front_door', 'locked', 'Front Door', { friendly_name: 'Front Door Lock', supported_features: 0 }],
  ['alarm_control_panel.home_alarm', 'disarmed', 'Front Door', { friendly_name: 'Home Alarm', supported_features: 7, code_format: 'number', code_arm_required: false }],
  ['valve.water_main', 'open', 'Garage', { friendly_name: 'Water Main', supported_features: 3 }],
  ['binary_sensor.front_door_motion', 'off', 'Front Door', { friendly_name: 'Front Door Motion', device_class: 'motion' }],
  ['binary_sensor.kitchen_window', 'on', 'Kitchen', { friendly_name: 'Kitchen Window', device_class: 'window' }],
  ['sensor.front_door_lock_battery', '14', 'Front Door', { friendly_name: 'Front Door Lock Battery', device_class: 'battery', unit_of_measurement: '%', state_class: 'measurement' }],
  ['sensor.home_power', '640', null, { friendly_name: 'Home Power', device_class: 'power', unit_of_measurement: 'W', state_class: 'measurement' }],
  ['person.alex', 'home', null, { friendly_name: 'Alex', device_trackers: ['device_tracker.alex_phone'] }],
  ['person.sam', 'Work', null, { friendly_name: 'Sam', device_trackers: ['device_tracker.sam_phone'] }],
  ['device_tracker.alex_phone', 'home', null, { friendly_name: 'Alex’s Phone', source_type: 'gps' }],
  ['device_tracker.sam_phone', 'Work', null, { friendly_name: 'Sam’s Phone', source_type: 'gps' }],
  ['sensor.alex_phone_battery', '78', null, { friendly_name: 'Alex’s Phone Battery', device_class: 'battery', unit_of_measurement: '%' }],
  ['sensor.sam_phone_battery', '34', null, { friendly_name: 'Sam’s Phone Battery', device_class: 'battery', unit_of_measurement: '%' }],
  ['calendar.family', 'off', null, { friendly_name: 'Family', message: 'Football practice', start_time: local(inHours(3)), end_time: local(inHours(4.5)), all_day: false }],
  ['calendar.bins', 'off', null, { friendly_name: 'Bins', message: 'Recycling', start_time: `${day(1)} 00:00:00`, end_time: `${day(2)} 00:00:00`, all_day: true }],
  ['scene.movie_night', '', null, { friendly_name: 'Movie Night' }],
  ['scene.good_morning', new Date(Date.now() - 50 * 60e3).toISOString(), null, { friendly_name: 'Good Morning' }],
  ['scene.bedtime', '', null, { friendly_name: 'Bedtime' }],
  // A camera from any other integration (Frigate, UniFi, Reolink…): no snapshot_of, live view through Home Assistant.
  ['sensor.front_door_last_detection', 'Person', null, { friendly_name: 'Front Door Last detection', created_at: new Date(Date.now() - 2 * 60e3).toISOString() }],
  ['camera.backyard', 'idle', 'Backyard', { friendly_name: 'Backyard', supported_features: 2, entity_picture: still(require('@/assets/images/demo/backyard.jpg')) }],
];

/** Pinned to Home the first time the demo opens, so the dashboard looks lived-in. */
export const DEMO_FAVOURITES = [
  'camera.front_door',
  'camera.living_room',
  'camera.backyard',
  'scene.movie_night',
  'scene.good_morning',
  'todo.shopping_list',
  'light.ceiling_lights',
  'light.tv_backlight',
  'light.kitchen_pendants',
  'media_player.living_room_tv',
  'fan.bedroom_fan',
  'switch.coffee_maker',
  'lock.front_door',
  'cover.garage_door',
  'alarm_control_panel.home_alarm',
  'lawn_mower.robot_mower',
];

const entity = (entity_id: string, state: string, attributes: Record<string, unknown>, at: string): HassEntity => ({
  entity_id,
  state,
  attributes,
  last_changed: at,
  last_updated: at,
  context: { id: at, user_id: null, parent_id: null },
});

/** A made-up last few hours for the Status tab's activity card (logbook entries, newest last). */
export function demoActivity() {
  const ago = (minutes: number) => Date.now() / 1000 - minutes * 60;
  return [
    { when: ago(410), entity_id: 'cover.garage_door', state: 'open' },
    { when: ago(402), entity_id: 'cover.garage_door', state: 'closed' },
    { when: ago(395), entity_id: 'lock.front_door', state: 'unlocked' },
    { when: ago(390), entity_id: 'lock.front_door', state: 'locked' },
    { when: ago(150), entity_id: 'lock.front_door', state: 'unlocked' },
    { when: ago(148), entity_id: 'lock.front_door', state: 'locked' },
    { when: ago(30), entity_id: 'cover.garage_door', state: 'closed', context_domain: 'automation', context_name: 'Bedtime' },
  ];
}

export function demoEntities(): HassEntities {
  const now = new Date().toISOString();
  return Object.fromEntries(SPECS.map(([id, state, , attrs]) => [id, entity(id, state, attrs, now)]));
}

// Entities that share a device, as a phone's tracker and its battery sensor do.
const SAME_DEVICE: Record<string, string> = {
  'sensor.alex_phone_battery': 'device_tracker.alex_phone',
  'sensor.sam_phone_battery': 'device_tracker.sam_phone',
};

export const DEMO_REGISTRY: { areas: Record<string, string>; devices: Record<string, Device> } = {
  areas: Object.fromEntries(SPECS.flatMap(([id, , room]) => (room ? [[id, room]] : []))),
  devices: Object.fromEntries(
    SPECS.map(([id, , room, attrs]) => [
      id,
      { id: `demo-${SAME_DEVICE[id] ?? id}`, area_id: room, name: String(attrs.friendly_name), name_by_user: null, manufacturer: 'Demo', model: null },
    ]),
  ),
};

/** Daily and hourly forecasts for the demo's weather.home. */
export function demoForecast(entityId: string | undefined, kind: 'daily' | 'hourly') {
  if (entityId !== 'weather.home') return [];
  const at = (h: number) => new Date(Date.now() + h * 3_600_000).toISOString();
  return kind === 'daily'
    ? [0, 1, 2, 3, 4].map((d) => ({ datetime: at(d * 24), condition: ['partlycloudy', 'sunny', 'cloudy', 'rainy', 'sunny'][d], temperature: [6, 8, 5, 3, 7][d], templow: [-1, 1, 0, -2, 0][d] }))
    : [0, 1, 2, 3, 4, 5].map((h) => ({ datetime: at(h), condition: h < 3 ? 'partlycloudy' : 'cloudy', temperature: 4 + Math.round(Math.sin(h / 2) * 2) }));
}

const SCENES: Record<string, [string, string, Record<string, unknown>?][]> = {
  'scene.movie_night': [
    ['light.ceiling_lights', 'off'],
    ['light.floor_lamp', 'on', { brightness: 60, color_mode: 'brightness' }],
    ['light.tv_backlight', 'on', { brightness: 140, hs_color: [265, 80], rgb_color: [140, 60, 255] }],
    ['media_player.living_room_tv', 'playing'],
    ['cover.living_room_blinds', 'closed', { current_position: 0 }],
  ],
  'scene.good_morning': [
    ['cover.living_room_blinds', 'open', { current_position: 100 }],
    ['light.ceiling_lights', 'on', { brightness: 255, color_mode: 'brightness' }],
    ['light.kitchen_pendants', 'on', { brightness: 255, color_mode: 'brightness' }],
    ['switch.coffee_maker', 'on'],
  ],
  'scene.bedtime': [
    ['light.ceiling_lights', 'off'],
    ['light.tv_backlight', 'off'],
    ['light.floor_lamp', 'off'],
    ['light.kitchen_pendants', 'off'],
    ['media_player.living_room_tv', 'off'],
    ['light.bedroom_lamp', 'on', { brightness: 50, color_mode: 'brightness' }],
    ['fan.bedroom_fan', 'on', { percentage: 50 }],
    ['lock.front_door', 'locked'],
    ['cover.garage_door', 'closed'],
  ],
};

const ids = (data: Record<string, any>): string[] => {
  const id = data.entity_id ?? data.target?.entity_id;
  return Array.isArray(id) ? id : id ? [id] : [];
};

/**
 * Applies a service call to the demo house the way Home Assistant would, for the services the app uses.
 * Unknown services do nothing.
 */
export function demoCall(entities: HassEntities, domain: string, service: string, data: Record<string, any>): HassEntities {
  const now = new Date().toISOString();
  const next = { ...entities };
  const set = (id: string, state: string | undefined, attrs: Record<string, unknown> = {}) => {
    const e = next[id];
    if (!e) return;
    next[id] = entity(id, state ?? e.state, { ...e.attributes, ...attrs }, now);
  };
  const { entity_id: _, ...extra } = data;

  if (domain === 'scene' || (domain === 'homeassistant' && ids(data)[0]?.startsWith('scene.'))) {
    for (const id of ids(data)) {
      for (const [target, state, attrs] of SCENES[id] ?? []) set(target, state, attrs);
      set(id, now);
    }
    return next;
  }

  if (domain === 'todo') {
    for (const id of ids(data)) {
      const e = next[id];
      if (!e) continue;
      const is = (i: TodoItem, key: unknown) => [key].flat().some((k) => k === i.uid || k === i.summary);
      let items = (e.attributes.items as TodoItem[] | undefined) ?? [];
      if (service === 'add_item') items = [...items, { uid: `${id}-${Date.now()}`, summary: String(data.item), status: 'needs_action' }];
      else if (service === 'update_item')
        items = items.map((i) => (is(i, data.item) ? { ...i, ...(data.status && { status: data.status }), ...(data.rename && { summary: data.rename }) } : i));
      else if (service === 'remove_item') items = items.filter((i) => !is(i, data.item));
      else if (service === 'remove_completed_items') items = items.filter((i) => i.status !== 'completed');
      set(id, left(items), { items });
    }
    return next;
  }

  for (const id of ids(data)) {
    const e = next[id];
    if (!e) continue;
    const isOn = !['off', 'docked', 'idle', 'standby'].includes(e.state);
    const kind = id.split('.')[0];
    if (kind === 'alarm_control_panel') {
      set(id, service === 'alarm_disarm' ? 'disarmed' : service.replace('alarm_arm_', 'armed_'));
      continue;
    }
    if (kind === 'lawn_mower') {
      const to: Record<string, string> = { start_mowing: 'mowing', pause: 'paused', dock: 'docked' };
      if (to[service]) set(id, to[service]);
      continue;
    }
    if (kind === 'valve') {
      if (service === 'open_valve' || service === 'close_valve') set(id, service === 'open_valve' ? 'open' : 'closed');
      continue;
    }
    if (kind === 'cover' || kind === 'lock') {
      const pos = service === 'set_cover_position' ? Number(data.position) : service === 'open_cover' ? 100 : service === 'close_cover' ? 0 : undefined;
      if (pos != null) set(id, pos > 0 ? 'open' : 'closed', 'current_position' in e.attributes ? { current_position: pos } : {});
      else if (service === 'lock') set(id, 'locked');
      else if (service === 'unlock' || service === 'open') set(id, 'unlocked');
      continue;
    }
    const onState = kind === 'media_player' ? 'playing' : 'on';
    if (service === 'turn_off' || (service === 'toggle' && isOn)) {
      set(id, 'off', kind === 'fan' ? { percentage: 0 } : {});
    } else if (service === 'turn_on' || service === 'toggle') {
      const attrs: Record<string, unknown> = { ...extra };
      if (kind === 'light' && attrs.brightness_pct != null) attrs.brightness = Math.round((Number(attrs.brightness_pct) / 100) * 255);
      if (kind === 'light' && e.attributes.brightness == null && attrs.brightness == null) attrs.brightness = 255;
      if (kind === 'fan' && !e.attributes.percentage && attrs.percentage == null) attrs.percentage = 50;
      set(id, onState, attrs);
    } else if (service === 'set_percentage') {
      set(id, Number(data.percentage) > 0 ? 'on' : 'off', { percentage: data.percentage });
    } else if (service === 'set_temperature') {
      set(id, data.hvac_mode, extra);
    } else if (service === 'set_hvac_mode') {
      // Like Home Assistant: one set point (temperature) in Heat or Cool, a low/high pair in Heat/Cool, none when off.
      // The pair is kept in _low/_high so switching back to Heat/Cool brings it back.
      const at = e.attributes;
      const low = at.target_temp_low ?? (e.state === 'heat' ? at.temperature : null) ?? at._low ?? 21;
      const high = at.target_temp_high ?? (e.state === 'cool' ? at.temperature : null) ?? at._high ?? 24;
      const mode = String(data.hvac_mode);
      set(id, mode, {
        _low: low,
        _high: high,
        temperature: mode === 'heat' ? low : mode === 'cool' ? high : null,
        target_temp_low: mode === 'heat_cool' ? low : null,
        target_temp_high: mode === 'heat_cool' ? high : null,
      });
    } else if (service === 'media_play_pause') {
      set(id, e.state === 'playing' ? 'paused' : 'playing');
    } else if (service === 'volume_set') {
      set(id, undefined, { volume_level: data.volume_level });
    } else if (service === 'start') {
      set(id, 'cleaning');
    } else if (service === 'pause') {
      set(id, 'paused');
    } else if (service === 'return_to_base' || service === 'stop') {
      set(id, 'docked');
    }
  }
  return next;
}
