import * as Haptics from 'expo-haptics';
import type { HassEntity } from 'home-assistant-js-websocket';
import { useEffect, useState } from 'react';
import { Alert, ScrollView, StyleSheet, View } from 'react-native';

import type { SFSymbol } from '@/components/symbol';
import { Chip } from '@/components/chip';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { byDomain, name, scenesOf, unavailable, useHA } from '@/ha';
import { runScene } from '@/scenes';

export type Part = 'morning' | 'day' | 'evening' | 'night';

export const partOf = (hour: number): Part =>
  hour < 5 ? 'night' : hour < 11 ? 'morning' : hour < 17 ? 'day' : hour < 22 ? 'evening' : 'night';

// Scenes whose names fit the time of day ("Good Morning" before 11, "Movie Night" in the evening, "Bedtime" at night).
// Whole words, so "Bedroom Bright" isn't a bedtime scene and "Network" isn't a work one.
const WORDS: Record<Part, RegExp> = {
  morning: /\b(morning|wake|wake ?up|sunrise|breakfast|rise)\b/i,
  day: /\b(day|daytime|work|focus|lunch)\b/i,
  evening: /\b(evening|movie|dinner|relax|cos[yi]|sunset|tv|film)\b/i,
  night: /\b(night|bed|bedtime|sleep|goodnight)\b/i,
};

const DOORS = ['garage', 'gate', 'door'];
// Only covers that say they're blinds: one with no class could be a garage door, and a window or awning isn't a
// blind to open every morning.
const BLINDS = ['blind', 'shade', 'shutter', 'curtain'];

export type Suggestion = { key: string; icon: SFSymbol; label: string; run: () => Promise<unknown> | void };

/**
 * What's worth a tap right now, from the time of day and the state of the house: close a garage door left open (any
 * time), lock up and close the blinds in the evening, the scenes that fit the hour, lights off at night, blinds open in
 * the morning. Nothing to set up; `skip` leaves out scenes already on screen.
 */
export function useRightNow(skip: string[] = []): Suggestion[] {
  const { conn, call, entities } = useHA();
  const [hour, setHour] = useState(() => new Date().getHours());
  useEffect(() => {
    const t = setInterval(() => setHour(new Date().getHours()), 60_000);
    return () => clearInterval(t);
  }, []);

  const part = partOf(hour);
  const ok = (list: HassEntity[]) => list.filter((e) => !unavailable(e));
  const covers = ok(byDomain(entities, 'cover'));
  const doors = covers.filter((e) => DOORS.includes(e.attributes.device_class ?? '') && ['open', 'opening'].includes(e.state));
  const blinds = covers.filter((e) => BLINDS.includes(e.attributes.device_class ?? ''));
  const openBlinds = blinds.filter((e) => e.state === 'open');
  const closedBlinds = blinds.filter((e) => e.state === 'closed');
  // Locks that lock without a code (a keypad lock with a code needs its own sheet).
  const unlocked = ok(byDomain(entities, 'lock')).filter((e) => e.state === 'unlocked' && !e.attributes.code_format);
  // Not light groups (a Hue room), whose bulbs are counted already.
  const lightsOn = ok(byDomain(entities, 'light')).filter((e) => e.state === 'on' && !Array.isArray(e.attributes.entity_id));
  // Alarms that arm without a code (a code needs the alarm's own sheet), in a mode they have: night, else home, else away.
  const alarms = ok(byDomain(entities, 'alarm_control_panel')).filter(
    (e) => e.state === 'disarmed' && (!e.attributes.code_format || e.attributes.code_arm_required === false),
  );
  const scenes = scenesOf(entities).filter((e) => !skip.includes(e.entity_id) && WORDS[part].test(name(e))).slice(0, 2);

  const send = (domain: string, service: string, ids: string[]) => () =>
    call(domain, service, { entity_id: ids }).then((ok) => {
      if (ok) Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    });
  const several = (list: HassEntity[], one: string, many: string) => (list.length === 1 ? `${one} ${name(list[0])}` : many);
  const late = part === 'evening' || part === 'night';

  return [
    ...doors.map((e) => ({ key: e.entity_id, icon: (e.attributes.device_class === 'garage' ? 'door.garage.closed' : 'door.left.hand.closed') as SFSymbol, label: `Close ${name(e)}`, run: send('cover', 'close_cover', [e.entity_id]) })),
    ...(late ? unlocked.map((e) => ({ key: e.entity_id, icon: 'lock.fill' as SFSymbol, label: `Lock ${name(e)}`, run: send('lock', 'lock', [e.entity_id]) })) : []),
    ...scenes.map((e) => ({
      key: e.entity_id,
      icon: 'sparkles' as SFSymbol,
      label: name(e),
      run: () => runScene(conn, call, e.entity_id).catch((err) => Alert.alert('Scene failed', err?.message ?? String(err))),
    })),
    ...(late && openBlinds.length
      ? [{ key: 'blinds-close', icon: 'blinds.horizontal.closed' as SFSymbol, label: several(openBlinds, 'Close', `Close ${openBlinds.length} blinds`), run: send('cover', 'close_cover', openBlinds.map((e) => e.entity_id)) }]
      : []),
    ...(part === 'morning' && closedBlinds.length
      ? [{ key: 'blinds-open', icon: 'blinds.horizontal.open' as SFSymbol, label: several(closedBlinds, 'Open', `Open ${closedBlinds.length} blinds`), run: send('cover', 'open_cover', closedBlinds.map((e) => e.entity_id)) }]
      : []),
    ...(part === 'night'
      ? alarms.flatMap((e) => {
          const f = e.attributes.supported_features ?? 0; // AlarmControlPanelEntityFeature: HOME 1, AWAY 2, NIGHT 4
          const mode = f & 4 ? 'night' : f & 1 ? 'home' : f & 2 ? 'away' : null;
          if (!mode) return [];
          return [{ key: e.entity_id, icon: 'lock.shield.fill' as SFSymbol, label: `Arm ${name(e)}${mode === 'night' ? ' (night)' : ''}`, run: send('alarm_control_panel', `alarm_arm_${mode}`, [e.entity_id]) }];
        })
      : []),
    ...(part === 'night' && lightsOn.length
      ? [{ key: 'lights-off', icon: 'lightbulb.slash' as SFSymbol, label: lightsOn.length === 1 ? `Turn off ${name(lightsOn[0])}` : `Turn off ${lightsOn.length} lights`, run: send('light', 'turn_off', lightsOn.map((e) => e.entity_id)) }]
      : []),
  ];
}

/** A row of what's worth a tap right now; nothing when there's nothing to suggest. */
export function RightNow({ skip }: { skip?: string[] }) {
  const items = useRightNow(skip);
  if (!items.length) return null;
  return (
    <View style={styles.section}>
      <ThemedText type="small" themeColor="textSecondary">
        Right now
      </ThemedText>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
        {items.map((s) => (
          <Chip key={s.key} icon={s.icon} label={s.label} onPress={() => void s.run()} />
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: Spacing.one },
  row: { gap: Spacing.two },
});
