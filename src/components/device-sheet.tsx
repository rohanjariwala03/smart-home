import Slider from '@react-native-community/slider';
import type { HassEntity } from 'home-assistant-js-websocket';
import { ActionSheetIOS, Alert, Button, Modal, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';

import { AlertRows } from '@/components/announce-settings';
import { useRemoveDevice } from '@/components/remove-devices';
import { Chip } from '@/components/chip';
import { ALARM_STATE, armModes, armOrDisarm, barrierState, codeKeyboard, guarded, openOrShut } from '@/components/device-tile';
import { ActivityCard, AwayCard, FollowCard, IconCard, NameRoomCard, RenameButton, TimerCard } from '@/components/device-extras';
import { ScheduleCard } from '@/components/schedule-card';
import { Thermostat } from '@/components/thermostat';
import { Card } from '@/components/screen';
import { FavouriteButton } from '@/favourites';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Toggle } from '@/components/toggle';
import { Spacing } from '@/constants/theme';
import { deviceName, isEcho, name, playerOn, unavailable, useHA, type Device } from '@/ha';
import { GoveeCard } from '@/govee';
import { isPad } from '@/orientation';
import { LightColour } from '@/components/light-colour';

const COLOR_MODES = ['hs', 'rgb', 'rgbw', 'rgbww', 'xy'];
export const SWATCHES: [number, number, number][] = [
  [255, 255, 255],
  [255, 147, 41],
  [255, 0, 0],
  [255, 0, 140],
  [160, 32, 240],
  [0, 80, 255],
  [0, 200, 200],
  [0, 200, 80],
];

export const VACUUM_STATE: Record<string, string> = {
  cleaning: 'Cleaning',
  docked: 'Docked',
  idle: 'Idle',
  paused: 'Paused',
  returning: 'Returning to dock',
  error: 'Needs attention',
};

const SWITCHABLE = ['light', 'switch', 'fan', 'input_boolean'];

// HA's VacuumEntityFeature bits.
const PAUSE = 4;
const RETURN_HOME = 16;
const LOCATE = 512;
// media_player features
const PLAY_PAUSE = 1;
const VOLUME_SET = 4;
const MUTE = 8;
const PREVIOUS = 16;
const NEXT = 32;
const VOLUME_STEP = 1024;

/** Everything about one device: its controls, schedules, and the device's other entities (energy, LED, …). */
export function DeviceSheet({ entity, onClose }: { entity: HassEntity; onClose: () => void }) {
  const { entities, devices } = useHA();
  const domain = entity.entity_id.split('.')[0];
  const removeDevice = useRemoveDevice();
  const { width } = useWindowDimensions();
  const device = devices[entity.entity_id];
  const others = device
    ? Object.values(entities)
        .filter((e) => e.entity_id !== entity.entity_id && devices[e.entity_id]?.id === device.id)
        .sort((a, b) => name(a).localeCompare(name(b)))
    : [];

  // On an iPad the thermostat gets the whole screen instead of a narrow sheet, in two columns when there's room.
  const full = domain === 'climate' && isPad;
  const wide = full && width >= 760;

  return (
    <Modal
      visible
      animationType="slide"
      presentationStyle={full ? 'fullScreen' : 'pageSheet'}
      supportedOrientations={['portrait', 'landscape']}
      onRequestClose={onClose}>
      <ThemedView style={styles.flex}>
        <ScrollView contentContainerStyle={[styles.sheet, full && styles.wideSheet]}>
          <View style={styles.header}>
            <ThemedText type="subtitle" numberOfLines={1} style={styles.flex}>
              {name(entity)}
            </ThemedText>
            <RenameButton entity={entity} />
            <FavouriteButton entityId={entity.entity_id} />
            <Pressable onPress={onClose} accessibilityRole="button" hitSlop={12}>
              <ThemedText type="linkPrimary">Done</ThemedText>
            </Pressable>
          </View>

          {domain === 'light' ? (
            <LightControls entity={entity} />
          ) : domain === 'vacuum' ? (
            <VacuumControls entity={entity} />
          ) : domain === 'media_player' ? (
            <MediaControls entity={entity} />
          ) : domain === 'cover' || domain === 'valve' ? (
            <CoverControls entity={entity} />
          ) : domain === 'lock' ? (
            <LockControls entity={entity} />
          ) : domain === 'climate' ? (
            <Thermostat entity={entity} wide={wide} />
          ) : domain === 'alarm_control_panel' ? (
            <AlarmControls entity={entity} />
          ) : (
            <Card dim={unavailable(entity)}>
              <Toggle entity={entity} label="Power" />
            </Card>
          )}

          {/* The Govee integration already brings scenes into Home Assistant; the app's own Govee key is for Matter lights. */}
          {domain === 'light' && !entity.attributes.effect_list?.length && <GoveeCard device={device} />}

          {(SWITCHABLE.includes(domain) || (domain === 'media_player' && !isEcho(entity))) && <TimerCard entity={entity} />}

          {domain !== 'climate' && <ScheduleCard entity={entity} />}

          {(SWITCHABLE.includes(domain) || (domain === 'media_player' && !isEcho(entity))) && <FollowCard entity={entity} />}

          {/kasa|tp-link/i.test(device?.manufacturer ?? '') && (
            <ThemedText type="small" themeColor="textSecondary">
              Schedules made in the Kasa app are stored on the switch itself, and Home Assistant can&apos;t see them
              (it talks to the switch over Matter). Add them here instead, then delete them in the Kasa app so they
              don&apos;t run twice. Schedules here run on your hub and work with Alexa too.
            </ThemedText>
          )}

          {SWITCHABLE.includes(domain) && <AwayCard entity={entity} />}

          {!['alarm_control_panel', 'climate'].includes(domain) && <ActivityCard entity={entity} />}

          {others.length > 0 && (
            <Card>
              <ThemedText type="smallBold">Device</ThemedText>
              {others.map((e) => (
                <EntityRow key={e.entity_id} entity={e} device={device} />
              ))}
            </Card>
          )}

          <AlertRows entity={entity} card />

          <NameRoomCard entity={entity} device={device} />

          {SWITCHABLE.includes(domain) && <IconCard entity={entity} />}

          {device && (
            <ThemedText type="small" themeColor="textSecondary" style={styles.center}>
              {[device.manufacturer, device.model].filter(Boolean).join(' · ')}
            </ThemedText>
          )}
          {device && (
            <Button title="Remove device" color="#FF453A" onPress={() => removeDevice(device.id, deviceName(device) ?? name(entity), onClose)} />
          )}
        </ScrollView>
      </ThemedView>
    </Modal>
  );
}

function LightControls({ entity }: { entity: HassEntity }) {
  const { call } = useHA();
  const a = entity.attributes;
  const modes: string[] = a.supported_color_modes ?? [];
  const on = entity.state === 'on';
  const dimmable = modes.some((m) => m !== 'onoff');
  const colored = modes.some((m) => COLOR_MODES.includes(m));
  const warmth = modes.includes('color_temp');
  const turnOn = (data: object) => call('light', 'turn_on', { entity_id: entity.entity_id, ...data });

  return (
    <>
      <Card dim={unavailable(entity)}>
        <Toggle entity={entity} label="Power" />
      </Card>

      {on && dimmable && (
        <Card>
          <View style={styles.row}>
            <ThemedText>Brightness</ThemedText>
            <ThemedText themeColor="textSecondary">{Math.round((a.brightness ?? 255) / 2.55)}%</ThemedText>
          </View>
          <Slider
            minimumValue={1}
            maximumValue={255}
            step={1}
            value={a.brightness ?? 255}
            onSlidingComplete={(brightness) => turnOn({ brightness })}
          />
        </Card>
      )}

      {on && (colored || warmth || a.effect_list?.length > 0) && (
        <Card>
          <LightColour entity={entity} />
        </Card>
      )}
    </>
  );
}

// CoverEntityFeature and LockEntityFeature bits.
const COVER_OPEN = 1;
const COVER_CLOSE = 2;
const COVER_POSITION = 4;
const COVER_STOP = 8;
const COVER_TILT = 128;
const LOCK_OPEN = 1;

/** Blinds, shutters, garage doors and gates: open, stop, close, and the position or slat angle if it has one. */
function CoverControls({ entity }: { entity: HassEntity }) {
  const { call } = useHA();
  const a = entity.attributes;
  const f: number = a.supported_features ?? 0;
  // A valve has the same features and services (open_valve, stop_valve, set_valve_position); it has no tilt.
  const domain = entity.entity_id.split('.')[0];
  const cover = (service: string, data?: object) => call(domain, service.replace('cover', domain), { entity_id: entity.entity_id, ...data });
  const basic = !f; // a cover that lists no features at all still opens and closes

  return (
    <Card dim={unavailable(entity)}>
      <ThemedText>{barrierState(entity)}</ThemedText>
      <View style={styles.wrap}>
        {basic || f & COVER_OPEN ? <Chip icon="arrow.up" label="Open" onPress={() => openOrShut(entity, true, call)} /> : null}
        {f & COVER_STOP ? <Chip icon="stop.fill" label="Stop" onPress={() => cover('stop_cover')} /> : null}
        {basic || f & COVER_CLOSE ? <Chip icon="arrow.down" label="Close" onPress={() => openOrShut(entity, false, call)} /> : null}
      </View>
      {f & COVER_POSITION && a.current_position != null ? (
        <View style={styles.section}>
          <ThemedText type="small" themeColor="textSecondary">Open {a.current_position}%</ThemedText>
          <Slider
            minimumValue={0}
            maximumValue={100}
            step={1}
            value={a.current_position}
            onSlidingComplete={(p) => {
              const position = Math.round(p);
              const move = () => cover('set_cover_position', { position });
              // Opening a garage door or gate further asks first, as the Open chip does.
              if (!guarded(entity) || position <= (a.current_position ?? 0)) return void move();
              Alert.alert(`Open ${name(entity)} to ${position}%?`, undefined, [
                { text: 'Cancel', style: 'cancel' },
                { text: 'Open', onPress: () => void move() },
              ]);
            }}
          />
        </View>
      ) : null}
      {f & COVER_TILT && a.current_tilt_position != null ? (
        <View style={styles.section}>
          <ThemedText type="small" themeColor="textSecondary">Slats {a.current_tilt_position}%</ThemedText>
          <Slider
            minimumValue={0}
            maximumValue={100}
            step={1}
            value={a.current_tilt_position}
            onSlidingComplete={(tilt) => cover('set_cover_tilt_position', { tilt_position: Math.round(tilt) })}
          />
        </View>
      ) : null}
    </Card>
  );
}

/** An alarm: each way it can be armed, and disarm; the code is asked for when the panel has one. */
function AlarmControls({ entity }: { entity: HassEntity }) {
  const { call } = useHA();
  const alarm = ['triggered', 'pending'].includes(entity.state);
  return (
    <Card dim={unavailable(entity)}>
      <ThemedText style={alarm && { color: '#FF453A' }}>{ALARM_STATE[entity.state] ?? entity.state}</ThemedText>
      <View style={styles.wrap}>
        {armModes(entity).map(([, service, label]) => (
          <Chip
            key={service}
            icon="lock.shield.fill"
            label={label}
            selected={entity.state === service.replace('alarm_arm_', 'armed_')}
            onPress={() => entity.state !== service.replace('alarm_arm_', 'armed_') && void armOrDisarm(entity, service, call)}
          />
        ))}
        <Chip
          icon="shield"
          label="Disarm"
          selected={entity.state === 'disarmed'}
          onPress={() => entity.state !== 'disarmed' && void armOrDisarm(entity, 'alarm_disarm', call)}
        />
      </View>
    </Card>
  );
}

/** A lock: lock, unlock (asks first), and open the latch if the lock can. */
function LockControls({ entity }: { entity: HassEntity }) {
  const { call } = useHA();
  const f: number = entity.attributes.supported_features ?? 0;
  const unlatch = (code?: string) => call('lock', 'open', { entity_id: entity.entity_id, ...(code ? { code } : {}) });
  const openLatch = () =>
    entity.attributes.code_format
      ? Alert.prompt(`Open ${name(entity)}`, "This unlocks it and releases the latch. Enter the lock's code.", [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Open', onPress: (code?: string) => void (code && unlatch(code)) },
        ], 'secure-text', '', codeKeyboard(entity.attributes.code_format))
      : Alert.alert(`Open ${name(entity)}?`, 'This unlocks it and releases the latch.', [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Open', onPress: () => void unlatch() },
        ]);

  return (
    <Card dim={unavailable(entity)}>
      <ThemedText>{barrierState(entity)}</ThemedText>
      {entity.state === 'jammed' && (
        <ThemedText type="small" themeColor="textSecondary">
          The lock says it&apos;s jammed. Check the door is shut properly, then lock it again.
        </ThemedText>
      )}
      <View style={styles.wrap}>
        <Chip icon="lock.fill" label="Lock" selected={entity.state === 'locked'} onPress={() => openOrShut(entity, false, call)} />
        <Chip icon="lock.open.fill" label="Unlock" selected={entity.state === 'unlocked'} onPress={() => openOrShut(entity, true, call)} />
        {f & LOCK_OPEN ? <Chip icon="door.left.hand.open" label="Open" onPress={openLatch} /> : null}
      </View>
    </Card>
  );
}

function VacuumControls({ entity }: { entity: HassEntity }) {
  const { call } = useHA();
  const a = entity.attributes;
  const features: number = a.supported_features ?? 0;
  const cleaning = entity.state === 'cleaning';
  const vac = (service: string, data?: object) => call('vacuum', service, { entity_id: entity.entity_id, ...data });
  const speeds: string[] = a.fan_speed_list ?? [];

  return (
    <>
      <Card dim={unavailable(entity)}>
        <ThemedText>{VACUUM_STATE[entity.state] ?? entity.state}</ThemedText>
        {entity.state === 'error' && a.last_error_message && (
          <ThemedText type="small" themeColor="textSecondary">
            {a.last_error_message}
          </ThemedText>
        )}
        <View style={styles.wrap}>
          {cleaning && features & PAUSE ? (
            <Chip icon="pause.fill" label="Pause" onPress={() => vac('pause')} />
          ) : (
            <Chip icon="play.fill" label={entity.state === 'paused' ? 'Resume' : 'Start'} onPress={() => vac('start')} />
          )}
          {features & RETURN_HOME ? <Chip icon="house.fill" label="Dock" onPress={() => vac('return_to_base')} /> : null}
          {features & LOCATE ? <Chip icon="speaker.wave.2.fill" label="Find" onPress={() => vac('locate')} /> : null}
        </View>
      </Card>

      {speeds.length > 0 && (
        <Card>
          <ThemedText>Suction</ThemedText>
          <View style={styles.wrap}>
            {speeds.map((s) => (
              <Chip key={s} label={s} selected={a.fan_speed === s} onPress={() => vac('set_fan_speed', { fan_speed: s })} />
            ))}
          </View>
        </Card>
      )}
    </>
  );
}

function MediaControls({ entity }: { entity: HassEntity }) {
  const { call } = useHA();
  const a = entity.attributes;
  const f: number = a.supported_features ?? 0;
  const echo = isEcho(entity); // a speaker: always on, nothing to power
  const on = echo ? !unavailable(entity) : playerOn(entity);
  const mp = (service: string, data?: object) => call('media_player', service, { entity_id: entity.entity_id, ...data });
  const sources: string[] = a.source_list ?? [];

  return (
    <>
      <Card dim={unavailable(entity)}>
        {echo ? (
          <ThemedText>{unavailable(entity) ? 'Offline' : entity.state === 'playing' ? (a.media_title ?? 'Playing') : 'Idle'}</ThemedText>
        ) : (
          <Toggle
            entity={entity}
            label="Power"
            isOn={on}
            onChange={(v) => mp(v ? 'turn_on' : 'turn_off')}
            status={(v) => (v ? (a.media_title ?? a.app_name ?? 'On') : 'Off')}
          />
        )}
        {on && f & VOLUME_SET && a.volume_level !== undefined ? (
          <View style={styles.section}>
            <ThemedText type="small" themeColor="textSecondary">Volume {Math.round(a.volume_level * 100)}%</ThemedText>
            <Slider value={a.volume_level} onSlidingComplete={(v) => mp('volume_set', { volume_level: Math.round(v * 100) / 100 })} />
          </View>
        ) : null}
        {on && (
          <View style={styles.wrap}>
            {f & VOLUME_STEP && !(f & VOLUME_SET) ? <Chip icon="speaker.wave.1.fill" label="Quieter" onPress={() => mp('volume_down')} /> : null}
            {f & VOLUME_STEP && !(f & VOLUME_SET) ? <Chip icon="speaker.wave.3.fill" label="Louder" onPress={() => mp('volume_up')} /> : null}
            {f & MUTE ? (
              <Chip
                icon="speaker.slash.fill"
                label={a.is_volume_muted ? 'Unmute' : 'Mute'}
                selected={!!a.is_volume_muted}
                onPress={() => mp('volume_mute', { is_volume_muted: !a.is_volume_muted })}
              />
            ) : null}
            {f & PREVIOUS ? <Chip icon="backward.fill" label="Back" onPress={() => mp('media_previous_track')} /> : null}
            {f & PLAY_PAUSE ? (
              <Chip icon={entity.state === 'playing' ? 'pause.fill' : 'play.fill'} label={entity.state === 'playing' ? 'Pause' : 'Play'} onPress={() => mp('media_play_pause')} />
            ) : null}
            {f & NEXT ? <Chip icon="forward.fill" label="Next" onPress={() => mp('media_next_track')} /> : null}
          </View>
        )}
      </Card>

      {on && sources.length > 0 && (
        <Card>
          <ThemedText>Input</ThemedText>
          <View style={styles.wrap}>
            {sources.map((s) => (
              <Chip key={s} label={s} selected={a.source === s} onPress={() => mp('select_source', { source: s })} />
            ))}
          </View>
        </Card>
      )}
    </>
  );
}

/**
 * A thermostat: the room's temperature, − / + for the target (sent once you stop tapping), mode and fan, and every
 * room sensor's reading. In Auto it keeps the room between a heat-to and a cool-to temperature.
 */
/** One of the device's other entities, with the control that fits its domain. */
function EntityRow({ entity, device }: { entity: HassEntity; device?: Device }) {
  const { call } = useHA();
  const domain = entity.entity_id.split('.')[0];
  const a = entity.attributes;
  // "Desk Plug Current consumption" → "Current consumption"
  const prefix = deviceName(device);
  const full = name(entity);
  const label = prefix && full.startsWith(`${prefix} `) ? full.slice(prefix.length + 1) : full;
  const set = (service: string, data: object) => call(domain, service, { entity_id: entity.entity_id, ...data });

  if (['switch', 'light', 'fan', 'input_boolean', 'siren'].includes(domain)) return <Toggle entity={entity} label={label} />;

  // A long list (a Govee light's 240 scenes) opens as a picker instead of a wall of chips.
  if (domain === 'select' && !unavailable(entity) && a.options.length > 8)
    return (
      <View style={styles.row}>
        <ThemedText style={styles.flex}>{label}</ThemedText>
        <Button
          title={a.options.includes(entity.state) ? entity.state : 'Choose…'}
          onPress={() =>
            ActionSheetIOS.showActionSheetWithOptions(
              { title: label, options: [...a.options, 'Cancel'], cancelButtonIndex: a.options.length },
              (i) => i < a.options.length && set('select_option', { option: a.options[i] }),
            )
          }
        />
      </View>
    );

  if (domain === 'select' && !unavailable(entity))
    return (
      <View style={styles.section}>
        <ThemedText>{label}</ThemedText>
        <View style={styles.wrap}>
          {(a.options as string[]).map((o) => (
            <Chip key={o} label={o} selected={entity.state === o} onPress={() => set('select_option', { option: o })} />
          ))}
        </View>
      </View>
    );

  if (domain === 'number' && !unavailable(entity))
    return (
      <View style={styles.section}>
        <View style={styles.row}>
          <ThemedText>{label}</ThemedText>
          <ThemedText themeColor="textSecondary">{stateText(entity)}</ThemedText>
        </View>
        <Slider
          minimumValue={a.min}
          maximumValue={a.max}
          step={a.step}
          value={Number(entity.state)}
          onSlidingComplete={(v) => set('set_value', { value: v })}
        />
      </View>
    );

  return (
    <View style={styles.row}>
      <ThemedText style={styles.flex}>{label}</ThemedText>
      {domain === 'button' ? (
        <Button title="Press" disabled={unavailable(entity)} onPress={() => set('press', {})} />
      ) : (
        <ThemedText themeColor="textSecondary">{stateText(entity)}</ThemedText>
      )}
    </View>
  );
}

/** An entity's state as people say it: units, Yes/No, dates. */
export function stateText(e: HassEntity) {
  const a = e.attributes;
  if (unavailable(e)) return 'Unavailable';
  if (a.device_class === 'timestamp') return new Date(e.state).toLocaleString();
  if (e.entity_id.startsWith('update.')) return e.state === 'on' ? 'Update available' : 'Up to date';
  if (e.entity_id.startsWith('binary_sensor.')) return e.state === 'on' ? 'Yes' : 'No';
  const n = Number(e.state);
  const v = Number.isFinite(n) && e.state.trim() !== '' ? String(a.device_class === 'temperature' ? Math.round(n) : Math.round(n * 100) / 100) : e.state;
  return a.unit_of_measurement ? `${v} ${a.unit_of_measurement}` : v;
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  center: { textAlign: 'center' },
  sheet: { padding: Spacing.three, gap: Spacing.three, paddingBottom: Spacing.six },
  wideSheet: { paddingHorizontal: Spacing.five, paddingTop: Spacing.five },
  header: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, paddingVertical: Spacing.two },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: Spacing.two },
  section: { gap: Spacing.two },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
});
