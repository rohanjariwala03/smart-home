import * as Haptics from 'expo-haptics';
import type { HassEntities, HassEntity } from 'home-assistant-js-websocket';
import { useIsFocused } from 'expo-router';
import { useEffect, useRef, useState, type ElementRef } from 'react';
import { Alert, findNodeHandle, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, {
  interpolateColor,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import { removeAutomation, setTimer, timerId } from '@/automations';
import { climateLook } from '@/climate';
import { showActionSheet } from '@/components/action-sheet';
import { tintOf, useIconMotion } from '@/components/icon-motion';
import { QuickControl, slideOf } from '@/components/quick-control';
import { MOWER_STATE, VACUUM_STATE } from '@/components/robot';
import { until, useTimer } from '@/components/device-extras';
import { SymbolView, type SFSymbol } from '@/components/symbol';
import { MAX_SCALE, ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useFavourites } from '@/favourites';
import { byDomain, isEcho, name, playerOn, players, switchables, unavailable, useHA, type Device } from '@/ha';
import { useTheme } from '@/hooks/use-theme';
import { useOptimistic } from '@/optimistic';

export const ICONS: Record<string, SFSymbol> = {
  light: 'lightbulb.fill',
  switch: 'power',
  fan: 'fan.fill',
  input_boolean: 'togglepower',
  scene: 'sparkles',
  script: 'play.fill',
  vacuum: 'robotic.vacuum.fill',
  lawn_mower: 'leaf.fill',
  todo: 'checklist',
  media_player: 'tv.fill',
  climate: 'thermometer.medium',
  cover: 'blinds.horizontal.closed',
  lock: 'lock.fill',
  valve: 'spigot.fill',
  alarm_control_panel: 'shield.lefthalf.filled',
};
/**
 * Icons you can give a device (Settings in its sheet), like the Kasa app's. Saved as the entity's icon in Home
 * Assistant, so every screen (and Home Assistant itself) shows it; Kasa's own icon never reaches Home Assistant.
 */
export const ICON_CHOICES: { mdi: string; symbol: SFSymbol; label: string }[] = [
  { mdi: 'mdi:lamp', symbol: 'lamp.table.fill', label: 'Lamp' },
  { mdi: 'mdi:floor-lamp', symbol: 'lamp.floor.fill', label: 'Floor lamp' },
  { mdi: 'mdi:desk-lamp', symbol: 'lamp.desk.fill', label: 'Desk lamp' },
  { mdi: 'mdi:ceiling-light', symbol: 'lamp.ceiling.fill', label: 'Ceiling light' },
  { mdi: 'mdi:lightbulb', symbol: 'lightbulb.fill', label: 'Bulb' },
  { mdi: 'mdi:led-strip-variant', symbol: 'light.strip.2.fill', label: 'Light strip' },
  { mdi: 'mdi:string-lights', symbol: 'sparkles', label: 'Decorative' },
  { mdi: 'mdi:pine-tree', symbol: 'tree.fill', label: 'Tree' },
  { mdi: 'mdi:fan', symbol: 'fan.fill', label: 'Fan' },
  { mdi: 'mdi:ceiling-fan', symbol: 'fan.ceiling.fill', label: 'Ceiling fan' },
  { mdi: 'mdi:television', symbol: 'tv.fill', label: 'TV' },
  { mdi: 'mdi:speaker', symbol: 'hifispeaker.fill', label: 'Speaker' },
  { mdi: 'mdi:coffee-maker', symbol: 'cup.and.saucer.fill', label: 'Coffee' },
  { mdi: 'mdi:radiator', symbol: 'heater.vertical.fill', label: 'Heater' },
  { mdi: 'mdi:air-purifier', symbol: 'air.purifier.fill', label: 'Purifier' },
  { mdi: 'mdi:router-wireless', symbol: 'wifi.router.fill', label: 'Router' },
  { mdi: 'mdi:power-socket-us', symbol: 'powerplug.fill', label: 'Plug' },
];

export const GAP = 12;
const AMBER: number[] = [255, 179, 0];

export const domainOf = (e: HassEntity) => e.entity_id.split('.')[0];

/** Blinds, shutters, garage doors and gates, water valves, and locks: open or shut rather than on or off. */
export const isBarrier = (e: HassEntity) => ['cover', 'lock', 'valve'].includes(domainOf(e));
/**
 * Open (a cover or valve open or moving open; a lock unlocked or opening). A jammed lock counts as open too: it isn't
 * locked, so its tile shows red and a tap tries to lock it again.
 */
export const isOpen = (e: HassEntity) =>
  domainOf(e) !== 'lock' ? ['open', 'opening'].includes(e.state) : ['unlocked', 'unlocking', 'open', 'opening', 'jammed'].includes(e.state);
/** Opening these lets someone in, so the app asks first. Closing or locking never asks. */
export const guarded = (e: HassEntity) =>
  domainOf(e) === 'lock' || (domainOf(e) === 'cover' && ['garage', 'gate', 'door'].includes(e.attributes.device_class ?? ''));

const BARRIER_STATE: Record<string, string> = {
  open: 'Open',
  closed: 'Closed',
  opening: 'Opening…',
  closing: 'Closing…',
  locked: 'Locked',
  unlocked: 'Unlocked',
  locking: 'Locking…',
  unlocking: 'Unlocking…',
  jammed: 'Jammed',
};
export const barrierState = (e: HassEntity) => {
  const pos: number | undefined = e.attributes.current_position;
  if (e.state === 'open' && pos != null && pos > 0 && pos < 100) return `${pos}% open`;
  return BARRIER_STATE[e.state] ?? e.state;
};

/** A garage door looks like one, a curtain like curtains; anything else is blinds. */
export function barrierIcon(e: HassEntity, open: boolean): SFSymbol {
  if (domainOf(e) === 'lock') return open ? 'lock.open.fill' : 'lock.fill';
  if (domainOf(e) === 'valve') return 'spigot.fill';
  switch (e.attributes.device_class) {
    case 'garage':
      return open ? 'door.garage.open' : 'door.garage.closed';
    case 'door':
    case 'gate':
      return open ? 'door.left.hand.open' : 'door.left.hand.closed';
    case 'curtain':
      return open ? 'curtains.open' : 'curtains.closed';
    case 'window':
      return open ? 'window.vertical.open' : 'window.vertical.closed';
    default:
      return open ? 'blinds.horizontal.open' : 'blinds.horizontal.closed';
  }
}

// CoverEntityFeature.STOP, and ValveEntityFeature.STOP
const COVER_STOP = 8;
/** A cover or valve moving now that a tap (or the menu) stops instead of reversing, like its wall button. */
const stops = (e: HassEntity) =>
  ['cover', 'valve'].includes(domainOf(e)) && ['opening', 'closing'].includes(e.state) && ((e.attributes.supported_features ?? 0) & COVER_STOP) > 0;

/** The keyboard for a lock's code: a number pad when its code_format only allows digits ("^\\d{4}$"). */
export const codeKeyboard = (format?: string) =>
  format === 'number' || /^\^?\\d(\{\d+(,\d*)?\}|[+*])?\$?$/.test(format ?? '') ? 'number-pad' : 'default';

/**
 * Open or close a cover, lock or unlock a lock. Asks first before opening a door, gate or lock, and for the lock's
 * code when it has one. `run` wraps the call (a tile shows the new position while it waits).
 */
export function openOrShut(
  entity: HassEntity,
  open: boolean,
  call: (domain: string, service: string, data: object) => Promise<boolean>,
  run: (send: () => Promise<boolean>) => void = (send) => void send(),
) {
  const domain = domainOf(entity);
  const lock = domain === 'lock';
  const service = lock ? (open ? 'unlock' : 'lock') : `${open ? 'open' : 'close'}_${domain}`;
  const send = (code?: string) => run(() => call(domainOf(entity), service, { entity_id: entity.entity_id, ...(code ? { code } : {}) }));
  const verb = lock ? (open ? 'Unlock' : 'Lock') : open ? 'Open' : 'Close';
  if (lock && entity.attributes.code_format)
    return Alert.prompt(`${verb} ${name(entity)}`, "Enter the lock's code.", [
      { text: 'Cancel', style: 'cancel' },
      { text: verb, onPress: (code?: string) => void (code && send(code)) },
    ], 'secure-text', '', codeKeyboard(entity.attributes.code_format));
  if (!open || !guarded(entity)) return send();
  Alert.alert(`${verb} ${name(entity)}?`, undefined, [
    { text: 'Cancel', style: 'cancel' },
    { text: verb, onPress: () => send() },
  ]);
}

const ARM_MODES: [bit: number, service: string, label: string][] = [
  [2, 'alarm_arm_away', 'Away'],
  [1, 'alarm_arm_home', 'Home'],
  [4, 'alarm_arm_night', 'Night'],
  [32, 'alarm_arm_vacation', 'Vacation'],
];
/** The ways this alarm can be armed. A panel that reports no features still arms away. */
export const armModes = (e: HassEntity) => {
  const f: number = e.attributes.supported_features ?? 0;
  const modes = ARM_MODES.filter(([bit]) => f & bit);
  return modes.length ? modes : ARM_MODES.slice(0, 1);
};
export const ALARM_STATE: Record<string, string> = {
  disarmed: 'Disarmed',
  armed_home: 'Armed home',
  armed_away: 'Armed away',
  armed_night: 'Armed night',
  armed_vacation: 'Armed vacation',
  armed_custom_bypass: 'Armed',
  arming: 'Arming…',
  disarming: 'Disarming…',
  pending: 'Alarm in a moment…',
  triggered: 'Alarm going off',
};

/**
 * Arm or disarm (`service`, e.g. alarm_arm_away or alarm_disarm), asking for the code when the panel has one (for
 * arming only if it needs it), and asking first before disarming one without a code (unless `confirm` is false).
 * Resolves whether it was done: false when cancelled or refused, so a switch can flip back.
 */
export function armOrDisarm(
  entity: HassEntity,
  service: string,
  call: (domain: string, service: string, data: object) => Promise<boolean>,
  confirm = true,
): Promise<boolean> {
  const a = entity.attributes;
  const disarm = service === 'alarm_disarm';
  const label = disarm ? 'Disarm' : `Arm ${ARM_MODES.find(([, s]) => s === service)?.[2].toLowerCase() ?? ''}`.trim();
  const send = (code?: string) =>
    call('alarm_control_panel', service, { entity_id: entity.entity_id, ...(code ? { code } : {}) }).then((ok) => {
      if (ok) Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      return ok;
    });
  if (a.code_format && (disarm || a.code_arm_required !== false))
    return new Promise((done) =>
      Alert.prompt(`${label} ${name(entity)}`, 'Enter the alarm code.', [
        { text: 'Cancel', style: 'cancel', onPress: () => done(false) },
        { text: label, onPress: (code?: string) => (code ? send(code).then(done) : done(false)) },
      ], 'secure-text', '', a.code_format === 'number' ? 'number-pad' : 'default'),
    );
  if (!disarm || !confirm) return send();
  return new Promise((done) =>
    Alert.alert(`Disarm ${name(entity)}?`, undefined, [
      { text: 'Cancel', style: 'cancel', onPress: () => done(false) },
      { text: 'Disarm', onPress: () => void send().then(done) },
    ]),
  );
}

/** A tap on an alarm: disarm it if it's on (or going off), else choose how to arm it (or just arm, with one way). */
export function alarmTap(entity: HassEntity, call: (domain: string, service: string, data: object) => Promise<boolean>, confirm = true) {
  if (entity.state !== 'disarmed') return void armOrDisarm(entity, 'alarm_disarm', call, confirm);
  const modes = armModes(entity);
  if (modes.length === 1) return void armOrDisarm(entity, modes[0][1], call);
  Alert.alert(`Arm ${name(entity)}`, undefined, [
    ...modes.map(([, service, label]) => ({ text: label, onPress: () => void armOrDisarm(entity, service, call) })),
    { text: 'Cancel', style: 'cancel' as const },
  ]);
}

/** On, for counting and "All off": a TV that's playing or idle counts too; an Echo never does. */
export const active = (e: HassEntity) => e.state === 'on' || (domainOf(e) === 'media_player' && !isEcho(e) && playerOn(e));

/**
 * Everything the app can control, by name. Switches that belong to a camera (Blink motion detection) live on the
 * Cameras tab, and a thermostat's settings switches (Ecobee's Mute, AirPlay) in its sheet.
 */
export const allDevices = (entities: HassEntities, registry: Record<string, Device>) =>
  [
    ...switchables(entities, registry),
    ...byDomain(entities, 'vacuum', 'lawn_mower', 'climate', 'cover', 'lock', 'valve'),
    // Blink's sync modules arm from the Cameras tab (so none until the registry says which those are).
    ...byDomain(entities, 'alarm_control_panel').filter((e) => registry[e.entity_id] && registry[e.entity_id].manufacturer !== 'Blink'),
    ...players(entities, registry),
  ].sort((a, b) =>
    name(a).localeCompare(name(b)),
  );

/**
 * As many tiles of at least 200 pt as fit (two on a phone, three to five on an iPad), edge to edge inside the padding.
 * Larger text (Settings › Accessibility) widens them, down to one per row on a phone.
 */
export const tileWidth = (screenWidth: number, fontScale = 1) => {
  const inner = screenWidth - Spacing.three * 2;
  const min = 200 * Math.min(Math.max(fontScale, 1), MAX_SCALE);
  const columns = Math.max(fontScale > 1.3 ? 1 : 2, Math.floor((inner + GAP) / (min + GAP)));
  return Math.floor((inner - GAP * (columns - 1)) / columns); // whole points, or rounding can push the last one to a new row
};

/** "All off", with a success tap once Home Assistant has done it. */
export const allOff = (call: (domain: string, service: string, data: object) => Promise<boolean>, on: HassEntity[]) =>
  call('homeassistant', 'turn_off', { entity_id: on.map((e) => e.entity_id) }).then((ok) => {
    if (ok) Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  });

/**
 * What a device tile shows and does: on or off (the tapped position until HA confirms), its state line, colour and
 * icon. A thermostat has no on/off tap (`toggle` is undefined): it glows while heating or cooling and opens its sheet.
 */
export function useDevice(entity: HassEntity) {
  const { call } = useHA();
  const { end } = useTimer(entity.entity_id);
  const off = unavailable(entity);
  const vacuum = domainOf(entity) === 'vacuum';
  const mower = domainOf(entity) === 'lawn_mower';
  const media = domainOf(entity) === 'media_player';
  const echo = isEcho(entity);
  const barrier = isBarrier(entity);
  const shown = useOptimistic(
    entity,
    barrier ? isOpen(entity) : vacuum ? entity.state === 'cleaning' : mower ? entity.state === 'mowing' : echo ? entity.state === 'playing' : active(entity),
  );
  const isOn = shown.isOn;
  const chosen = ICON_CHOICES.find((c) => c.mdi === entity.attributes.icon)?.symbol;
  const icon: SFSymbol = chosen ?? (echo ? 'homepod.fill' : (ICONS[domainOf(entity)] ?? 'power'));
  const [r, g, b] = (entity.attributes.rgb_color as number[] | undefined) ?? tintOf(icon) ?? AMBER;
  const brightness: number | undefined = entity.attributes.brightness;
  const state =
    off ? 'Unavailable'
    : vacuum ? (VACUUM_STATE[entity.state] ?? entity.state)
    : mower ? (MOWER_STATE[entity.state] ?? entity.state)
    : echo ? (isOn ? (entity.attributes.media_title ?? 'Playing') : 'Idle')
    : shown.waiting && !media ? (isOn ? 'Turning on…' : 'Turning off…')
    : !isOn ? 'Off'
    : media ? (entity.attributes.app_name ?? (entity.state === 'playing' ? 'Playing' : 'On'))
    : brightness ? `${Math.round(brightness / 2.55)}%`
    : 'On';
  const timer = end ? ` · ⏱ ${until(end)}` : '';
  if (domainOf(entity) === 'climate') {
    const look = climateLook(entity);
    return { off, isOn: !off && look.working, state: off ? 'Unavailable' : look.state, timer, rgb: look.rgb, icon: look.icon, toggle: undefined };
  }
  if (domainOf(entity) === 'alarm_control_panel') {
    const armed = entity.state !== 'disarmed';
    const alarm = ['triggered', 'pending'].includes(entity.state);
    return {
      off,
      isOn: !off && armed,
      state: off ? 'Unavailable' : (ALARM_STATE[entity.state] ?? entity.state),
      timer,
      rgb: alarm ? [255, 69, 58] : [48, 209, 88],
      icon: chosen ?? (armed ? 'lock.shield.fill' : 'shield'),
      toggle: () => alarmTap(entity, call),
    };
  }
  if (barrier) {
    const lock = domainOf(entity) === 'lock';
    const pending = isOn ? (lock ? 'Unlocking…' : 'Opening…') : lock ? 'Locking…' : 'Closing…';
    return {
      off,
      isOn,
      state: off ? 'Unavailable' : shown.waiting ? pending : barrierState(entity),
      timer,
      rgb: entity.state === 'jammed' ? [255, 69, 58] : AMBER,
      icon: chosen ?? barrierIcon(entity, isOn),
      toggle: () => {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        // A moving garage door or blind stops on a tap, like its wall button.
        if (stops(entity)) return void call(domainOf(entity), `stop_${domainOf(entity)}`, { entity_id: entity.entity_id });
        openOrShut(entity, !isOn, call, (send) => shown.set(!isOn, send));
      },
    };
  }

  const toggle = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    // Vacuums and mowers have no toggle: tap starts, or pauses while working. An Echo plays or pauses.
    shown.set(!isOn, () =>
      vacuum
        ? call('vacuum', isOn ? 'pause' : 'start', { entity_id: entity.entity_id })
        : mower
        ? call('lawn_mower', isOn ? 'pause' : 'start_mowing', { entity_id: entity.entity_id })
        : echo
        ? call('media_player', 'media_play_pause', { entity_id: entity.entity_id })
        : call(domainOf(entity), isOn ? 'turn_off' : 'turn_on', { entity_id: entity.entity_id }),
    );
  };
  return { off, isOn, state, timer, rgb: [r, g, b], icon, toggle };
}

/**
 * A device, Home Assistant style: tap the icon to switch it, tap the rest for its settings. The icon flips the moment
 * it's tapped and fades between colours; a change made elsewhere (Alexa, a schedule) gives a light tap while you look.
 */
export function Tile({ entity, width, onSettings }: { entity: HassEntity; width: number; onSettings: () => void }) {
  const theme = useTheme();
  const { off, isOn, state, timer, rgb: [r, g, b], icon, toggle: flip } = useDevice(entity);
  const reading: number | undefined = domainOf(entity) === 'climate' && !off ? entity.attributes.current_temperature : undefined;
  const lines = useWindowDimensions().fontScale > 1.3 ? 2 : 1; // long names wrap once text is large
  const { style: motion } = useIconMotion(icon, entity, isOn);

  const progress = useSharedValue(isOn ? 1 : 0);
  const pop = useSharedValue(1);
  const focused = useIsFocused();
  const tapped = useRef(false);
  const was = useRef(isOn);
  useEffect(() => {
    if (was.current === isOn) return;
    was.current = isOn;
    progress.set(withTiming(isOn ? 1 : 0, { duration: 250 }));
    pop.set(withSequence(withTiming(1.15, { duration: 120 }), withSpring(1)));
    if (!tapped.current && focused) Haptics.selectionAsync();
    tapped.current = false;
  }, [isOn, focused, progress, pop]);
  const onBg = `rgba(${r},${g},${b},0.2)`;
  const iconStyle = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(progress.value, [0, 1], [theme.backgroundSelected, onBg]),
    transform: [{ scale: pop.value }],
  }));
  // The whole tile warms up in the device's colour while it's on, so what's on reads at a glance.
  const fillStyle = useAnimatedStyle(() => ({ opacity: progress.value }));

  const toggle = () => {
    tapped.current = true;
    flip?.();
  };
  const tile = useRef<ElementRef<typeof Pressable>>(null);
  const menu = useTileMenu(entity, isOn, flip && toggle, onSettings, tile);
  // Press and hold: a big slider for what can be dimmed, opened or sped up (Apple Home style); the menu otherwise.
  const [sliding, setSliding] = useState(false);
  const hold = () => {
    if (off || !slideOf(entity)) return menu();
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    setSliding(true);
  };

  return (
    <Pressable
      ref={tile}
      accessibilityRole="button"
      accessibilityLabel={`${name(entity)}, ${state}`}
      accessibilityHint="Opens timers, schedules and settings"
      onPress={onSettings}
      onLongPress={hold}
      accessibilityActions={[{ name: 'longpress', label: 'More options' }]}
      onAccessibilityAction={menu}
      style={({ pressed }) => [styles.tile, { width, backgroundColor: theme.backgroundElement, boxShadow: theme.shadow }, pressed && styles.pressed]}>
      <Animated.View pointerEvents="none" style={[styles.fill, { backgroundColor: `rgba(${r},${g},${b},0.16)` }, fillStyle]} />
      <Pressable
        disabled={off}
        accessibilityRole={flip ? 'switch' : 'button'}
        accessibilityLabel={name(entity)}
        accessibilityState={flip ? { checked: isOn, disabled: off } : { disabled: off }}
        hitSlop={8}
        onLongPress={hold}
        onPress={flip ? toggle : onSettings}>
        <Animated.View style={[styles.icon, iconStyle, off && styles.dim]}>
          {reading != null ? (
            // A thermostat shows the temperature instead of an icon.
            <ThemedText style={[styles.reading, { color: isOn ? `rgb(${r},${g},${b})` : theme.text }]}>{Math.round(reading)}°</ThemedText>
          ) : (
            <Animated.View style={motion}>
              <SymbolView name={icon} size={18} tintColor={isOn ? `rgb(${r},${g},${b})` : theme.textSecondary} />
            </Animated.View>
          )}
        </Animated.View>
      </Pressable>
      <View style={styles.text}>
        <ThemedText type="small" numberOfLines={lines} style={styles.tileName}>
          {name(entity)}
        </ThemedText>
        <ThemedText type="small" themeColor="textSecondary" numberOfLines={lines} style={styles.state}>
          {state}
          {timer}
        </ThemedText>
      </View>
      {sliding && (
        <QuickControl
          entity={entity}
          color={`rgb(${r},${g},${b})`}
          onClose={() => setSliding(false)}
          onMore={() => {
            setSliding(false);
            setTimeout(menu, 350); // after the slider has faded out
          }}
        />
      )}
    </Pressable>
  );
}

/** Hold a tile for a menu: switch it, a quick timer, pin it to Home, or its settings. */
function useTileMenu(entity: HassEntity, isOn: boolean, toggle: (() => void) | undefined, onSettings: () => void, anchor: { current: unknown }) {
  const { creds } = useHA();
  const { end } = useTimer(entity.entity_id);
  const { isFavourite, toggle: pin } = useFavourites();
  const id = entity.entity_id;
  // The same devices whose sheet has a Timer card.
  const timed = !!creds && (['light', 'switch', 'fan', 'input_boolean'].includes(domainOf(entity)) || (domainOf(entity) === 'media_player' && !isEcho(entity)));
  const lock = domainOf(entity) === 'lock';
  const verb =
    domainOf(entity) === 'alarm_control_panel' ? (isOn ? 'Disarm' : 'Arm')
    : ['vacuum', 'lawn_mower'].includes(domainOf(entity)) ? (isOn ? 'Pause' : 'Start') // a tap does the same
    : !isBarrier(entity) ? (isOn ? 'Turn off' : 'Turn on')
    : stops(entity) ? 'Stop' // the same as a tap
    : lock ? (isOn ? 'Lock' : 'Unlock')
    : isOn ? 'Close' : 'Open';
  const failed = (e: any) => Alert.alert('Timer failed', e?.message ?? String(e));
  const timer = (min: number) => () => creds && setTimer(creds, id, name(entity), !isOn, new Date(Date.now() + min * 60e3)).catch(failed);
  const items: [string, (() => unknown) | false | undefined][] = [
    [verb, toggle],
    [end ? `Cancel timer (${until(end)} left)` : '', timed && !!end && (() => creds && removeAutomation(creds, timerId(id)).catch(failed))],
    [`${verb} in 30 min`, timed && !end && timer(30)],
    [`${verb} in 1 hour`, timed && !end && timer(60)],
    [isFavourite(id) ? 'Remove from Home' : 'Add to Home', () => pin(id)],
    ['Settings', onSettings],
  ];
  return () => {
    const shown = items.filter(([, run]) => run) as [string, () => unknown][];
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    showActionSheet(name(entity), shown.map(([label]) => label), (i) => shown[i][1](), findNodeHandle(anchor.current as never) ?? undefined);
  };
}

/** Grey tiles while the first states load, gently pulsing (still with Reduce Motion on). */
export function Placeholders({ count, width }: { count: number; width: number }) {
  const theme = useTheme();
  const still = useReducedMotion();
  const pulse = useSharedValue(1);
  useEffect(() => {
    if (!still) pulse.set(withRepeat(withTiming(0.4, { duration: 800 }), -1, true));
  }, [still, pulse]);
  const style = useAnimatedStyle(() => ({ opacity: pulse.value }));
  return Array.from({ length: count }, (_, i) => (
    <Animated.View key={i} accessibilityElementsHidden style={[styles.tile, { width, backgroundColor: theme.backgroundElement }, style]} />
  ));
}

const styles = StyleSheet.create({
  tile: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 14, paddingHorizontal: 12, minHeight: 64 },
  fill: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, borderRadius: 14 },
  reading: { fontSize: 14, fontWeight: '700', fontVariant: ['tabular-nums'] },
  icon: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  text: { flex: 1 },
  tileName: { fontWeight: '600', lineHeight: 18 },
  state: { fontSize: 13, lineHeight: 17 },
  dim: { opacity: 0.45 },
  pressed: { opacity: 0.7 },
});
