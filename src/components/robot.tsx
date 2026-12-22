import * as Haptics from 'expo-haptics';
import type { HassEntity } from 'home-assistant-js-websocket';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { Chip } from '@/components/chip';
import { useIconMotion } from '@/components/icon-motion';
import { Card } from '@/components/screen';
import { SymbolView, type SFSymbol } from '@/components/symbol';
import { MAX_SCALE, ThemedText } from '@/components/themed-text';
import { unavailable, useHA } from '@/ha';
import { useTheme } from '@/hooks/use-theme';

// Robot vacuums and lawn mowers: what they're doing, big, with the one button you want right now underneath.

export const VACUUM_STATE: Record<string, string> = {
  cleaning: 'Cleaning',
  docked: 'Docked',
  idle: 'Idle',
  paused: 'Paused',
  returning: 'Returning to dock',
  error: 'Needs attention',
};
export const MOWER_STATE: Record<string, string> = {
  mowing: 'Mowing',
  docked: 'Docked',
  paused: 'Paused',
  returning: 'Heading back to dock',
  error: 'Needs attention',
};

// Home Assistant's VacuumEntityFeature and LawnMowerEntityFeature bits.
const VAC_PAUSE = 4;
const VAC_DOCK = 16;
const VAC_LOCATE = 512;
const MOW_START = 1;
const MOW_PAUSE = 2;
const MOW_DOCK = 4;

const GREEN = [48, 209, 88];
const RED = [255, 69, 58];

/** Its own battery_level, else the battery sensor on the same device (how most mowers report it). */
function useBattery(entity: HassEntity): number | undefined {
  const { entities, devices } = useHA();
  const own = entity.attributes.battery_level;
  if (typeof own === 'number') return own;
  const device = devices[entity.entity_id]?.id;
  if (!device) return undefined;
  const sensor = Object.values(entities).find(
    (e) => e.entity_id.startsWith('sensor.') && e.attributes.device_class === 'battery' && devices[e.entity_id]?.id === device,
  );
  const level = Number(sensor?.state);
  return sensor && Number.isFinite(level) ? level : undefined;
}

const batteryIcon = (n: number): SFSymbol =>
  n > 87 ? 'battery.100percent' : n > 62 ? 'battery.75percent' : n > 37 ? 'battery.50percent' : n > 12 ? 'battery.25percent' : 'battery.0percent';

type Action = { icon: SFSymbol; label: string; run: () => void };

function RobotCard({ entity, icon, working, state, detail, main, more }: {
  entity: HassEntity;
  icon: SFSymbol;
  working: boolean;
  state: string;
  detail?: string;
  main?: Action;
  more: Action[];
}) {
  const theme = useTheme();
  const battery = useBattery(entity);
  const off = unavailable(entity);
  const [r, g, b] = entity.state === 'error' ? RED : GREEN;
  const lit = working || entity.state === 'error';
  const { style: motion } = useIconMotion(icon, entity, working);
  const low = battery != null && battery <= 20;

  return (
    <Card dim={off}>
      <View style={styles.top}>
        <View style={[styles.badge, { backgroundColor: lit ? `rgba(${r},${g},${b},0.18)` : theme.backgroundSelected }]}>
          <Animated.View style={motion}>
            <SymbolView name={icon} size={30} tintColor={lit ? `rgb(${r},${g},${b})` : theme.textSecondary} />
          </Animated.View>
        </View>
        <View style={styles.flex} accessible accessibilityLabel={[state, battery != null && `battery ${battery}%`, detail].filter(Boolean).join(', ')}>
          <ThemedText style={styles.state} maxFontSizeMultiplier={1.5}>
            {off ? 'Unavailable' : state}
          </ThemedText>
          {(battery != null || detail) && (
            <View style={styles.line}>
              {battery != null && (
                <>
                  <SymbolView name={batteryIcon(battery)} size={15} tintColor={low ? `rgb(${RED.join(',')})` : theme.textSecondary} />
                  <ThemedText type="small" style={low && { color: `rgb(${RED.join(',')})` }} themeColor="textSecondary">
                    {Math.round(battery)}%
                  </ThemedText>
                </>
              )}
              {detail && (
                <ThemedText type="small" themeColor="textSecondary" style={styles.flex} numberOfLines={2}>
                  {battery != null ? `· ${detail}` : detail}
                </ThemedText>
              )}
            </View>
          )}
        </View>
      </View>

      {main && !off && (
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
            main.run();
          }}
          style={({ pressed }) => [styles.main, { backgroundColor: working ? theme.backgroundSelected : `rgb(${GREEN.join(',')})` }, pressed && styles.pressed]}>
          <SymbolView name={main.icon} size={17} tintColor={working ? theme.text : '#fff'} />
          <ThemedText maxFontSizeMultiplier={MAX_SCALE} style={[styles.mainLabel, { color: working ? theme.text : '#fff' }]}>
            {main.label}
          </ThemedText>
        </Pressable>
      )}
      {more.length > 0 && !off && (
        <View style={styles.more}>
          {more.map((a) => (
            <Chip key={a.label} icon={a.icon} label={a.label} onPress={a.run} />
          ))}
        </View>
      )}
    </Card>
  );
}

export function VacuumControls({ entity }: { entity: HassEntity }) {
  const { call } = useHA();
  const a = entity.attributes;
  const f: number = a.supported_features ?? 0;
  const cleaning = entity.state === 'cleaning';
  const vac = (service: string, data?: object) => () => void call('vacuum', service, { entity_id: entity.entity_id, ...data });
  const speeds: string[] = a.fan_speed_list ?? [];

  return (
    <>
      <RobotCard
        entity={entity}
        icon="robotic.vacuum.fill"
        working={cleaning}
        state={VACUUM_STATE[entity.state] ?? entity.state}
        detail={entity.state === 'error' ? a.last_error_message : entity.state === 'returning' ? 'On its way back' : undefined}
        main={
          cleaning && f & VAC_PAUSE
            ? { icon: 'pause.fill', label: 'Pause', run: vac('pause') }
            : { icon: 'play.fill', label: entity.state === 'paused' ? 'Resume cleaning' : 'Start cleaning', run: vac('start') }
        }
        more={[
          ...(f & VAC_DOCK && entity.state !== 'docked' ? [{ icon: 'house.fill' as const, label: 'Send to dock', run: vac('return_to_base') }] : []),
          ...(f & VAC_LOCATE ? [{ icon: 'speaker.wave.2.fill' as const, label: 'Find it', run: vac('locate') }] : []),
        ]}
      />

      {speeds.length > 0 && (
        <Card>
          <ThemedText>Suction</ThemedText>
          <View style={styles.more}>
            {speeds.map((s) => (
              <Chip key={s} label={s} selected={a.fan_speed === s} onPress={vac('set_fan_speed', { fan_speed: s })} />
            ))}
          </View>
        </Card>
      )}
    </>
  );
}

export function MowerControls({ entity }: { entity: HassEntity }) {
  const { call } = useHA();
  const f: number = entity.attributes.supported_features ?? 0;
  const mowing = entity.state === 'mowing';
  const mow = (service: string) => () => void call('lawn_mower', service, { entity_id: entity.entity_id });
  const detail: Record<string, string> = {
    docked: 'Ready to mow',
    paused: 'Stopped on the lawn',
    returning: 'On its way back',
    error: 'Check the mower or its app',
  };

  return (
    <RobotCard
      entity={entity}
      icon="leaf.fill"
      working={mowing}
      state={MOWER_STATE[entity.state] ?? entity.state}
      detail={detail[entity.state]}
      main={
        mowing && f & MOW_PAUSE
          ? { icon: 'pause.fill', label: 'Pause', run: mow('pause') }
          : f & MOW_START && !mowing
            ? { icon: 'play.fill', label: entity.state === 'paused' ? 'Resume mowing' : 'Start mowing', run: mow('start_mowing') }
            : undefined
      }
      more={f & MOW_DOCK && !['docked', 'returning'].includes(entity.state) ? [{ icon: 'house.fill', label: 'Send to dock', run: mow('dock') }] : []}
    />
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  top: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  badge: { width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center' },
  state: { fontSize: 22, lineHeight: 28, fontWeight: '700' },
  line: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2 },
  main: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    minHeight: 50,
    borderRadius: 14,
    marginTop: 4,
  },
  mainLabel: { fontSize: 17, fontWeight: '700' },
  more: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  pressed: { opacity: 0.75, transform: [{ scale: 0.98 }] },
});
