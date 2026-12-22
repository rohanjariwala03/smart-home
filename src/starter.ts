import type { HassEntities } from 'home-assistant-js-websocket';

import { allDevices, domainOf } from '@/components/device-tile';
import { camerasOf, isEcho, scenesOf, unavailable, type Device } from '@/ha';
import { listsOf } from '@/todo';

/**
 * What Home starts with the first time it connects to someone's Home Assistant, so nobody has to build a dashboard
 * first: up to 4 cameras, 4 scenes, the first to-do list, the locks and garage doors, then lights and TVs (lights in a
 * room first).
 * The thermostat and weather are always on Home anyway.
 */
export function starterFavourites(entities: HassEntities, registry: Record<string, Device>, areas: Record<string, string>) {
  const ok = <T extends { entity_id: string }>(list: T[]) => list.filter((e) => !unavailable(entities[e.entity_id]));
  const cameras = ok(camerasOf(entities, registry)).slice(0, 4);
  const scenes = ok(scenesOf(entities).filter((e) => domainOf(e) === 'scene'));
  const devices = ok(allDevices(entities, registry));
  const door = (e: (typeof devices)[number]) =>
    domainOf(e) === 'lock' || (domainOf(e) === 'cover' && ['garage', 'gate', 'door'].includes(e.attributes.device_class ?? ''));
  const doors = devices.filter(door).slice(0, 4);
  const lights = devices
    .filter((e) => domainOf(e) === 'light')
    .sort((a, b) => Number(!areas[a.entity_id]) - Number(!areas[b.entity_id]))
    .slice(0, 6);
  const tvs = devices.filter((e) => domainOf(e) === 'media_player' && !isEcho(e)).slice(0, 2);
  const lists = ok(listsOf(entities)).slice(0, 1);
  return [...cameras, ...scenes.slice(0, 4), ...lists, ...doors, ...lights, ...tvs].map((e) => e.entity_id);
}
