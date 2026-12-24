import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { SymbolView, type SFSymbol } from '@/components/symbol';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { batteries, binaries, isLow, mainEntities } from '@/automations';
import { byDomain, deviceName, name, unavailable, useHA } from '@/ha';
import { useTheme } from '@/hooks/use-theme';

type Fact = { key: string; icon: SFSymbol; tint: string; label: string; open?: '/status' | '/devices' };

// A calendar that's really a bin/collection schedule (Waste Collection Schedule, or one the family named so).
const BINS = /\b(bins?|waste|garbage|trash|recycl\w*|rubbish|compost|refuse)\b/i;

/** A calendar's current or next event ("2026-12-24 18:00:00", local), as a short label when it's today or tomorrow. */
function when(e: { attributes: Record<string, any> }, now = new Date()) {
  const start = e.attributes.start_time ? new Date(String(e.attributes.start_time).replace(' ', 'T')) : undefined;
  if (!start || Number.isNaN(+start) || !e.attributes.message) return;
  const end = e.attributes.end_time ? new Date(String(e.attributes.end_time).replace(' ', 'T')) : start;
  if (end < now) return;
  const days = Math.round((new Date(start).setHours(0, 0, 0, 0) - new Date(now).setHours(0, 0, 0, 0)) / 864e5);
  if (days > 1) return;
  const day = days <= 0 ? (start <= now ? 'Now' : 'Today') : 'Tomorrow';
  const time = e.attributes.all_day ? '' : start.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  return { start: +start, day, time, what: String(e.attributes.message) };
}

const GREEN = '#30D158';
const AMBER = '#FF9F0A';
const RED = '#FF453A';

/**
 * The house in one line under Home's greeting: who's home, power right now, open windows and doors, low batteries,
 * offline devices and updates. Only what the house has; tap one for the screen with the details.
 */
export function Glance() {
  const { entities, devices } = useHA();
  const theme = useTheme();
  const facts: Fact[] = [];

  const people = byDomain(entities, 'person').filter((e) => !unavailable(e));
  if (people.length) {
    const home = people.filter((e) => e.state === 'home');
    const label = !home.length ? 'Nobody home' : home.length === people.length && people.length > 1 ? 'Everyone home' : home.length === 1 ? `${name(home[0])} home` : `${home.length} home`;
    facts.push({ key: 'people', icon: 'person.fill', tint: home.length ? GREEN : theme.textSecondary, label });
  }

  const events = byDomain(entities, 'calendar').filter((e) => !unavailable(e));
  const bins = events
    .filter((e) => BINS.test(name(e)) || BINS.test(String(e.attributes.message ?? '')))
    .flatMap((e) => when(e) ?? [])
    .sort((a, b) => a.start - b.start)[0];
  if (bins) facts.push({ key: 'bins', icon: 'trash.fill', tint: '#30D158', label: `Bins ${bins.day.toLowerCase()}: ${bins.what}` });
  const next = events
    .filter((e) => !BINS.test(name(e)) && !BINS.test(String(e.attributes.message ?? '')))
    .flatMap((e) => when(e) ?? [])
    .sort((a, b) => a.start - b.start)[0];
  if (next)
    facts.push({
      key: 'event',
      icon: 'calendar',
      tint: '#0A84FF',
      label: `${next.day === 'Today' && next.time ? next.time : [next.day, next.time].filter(Boolean).join(' ')} · ${next.what}`,
    });

  const power = byDomain(entities, 'sensor').filter(
    (e) => e.attributes.device_class === 'power' && (e.attributes.unit_of_measurement ?? 'W') === 'W' && !unavailable(e),
  );
  if (power.length) {
    const watts = Math.round(power.reduce((sum, e) => sum + (Number(e.state) || 0), 0));
    facts.push({ key: 'power', icon: 'bolt.fill', tint: theme.tint, label: `${watts.toLocaleString()} W now`, open: '/status' });
  }

  const open = ['window', 'door', 'garage_door', 'opening'].flatMap((cls) => binaries(entities, cls)).filter((e) => e.state === 'on');
  if (open.length)
    facts.push({
      key: 'open',
      icon: 'window.vertical.open',
      tint: AMBER,
      label: open.length === 1 ? `${name(open[0])} open` : `${open.length} open`,
    });

  const low = batteries(entities).filter(isLow);
  if (low.length)
    facts.push({ key: 'battery', icon: 'battery.25percent', tint: AMBER, label: `${low.length} low ${low.length === 1 ? 'battery' : 'batteries'}`, open: '/status' });

  const offline = new Set(
    mainEntities(entities, devices)
      .filter((e) => e.state === 'unavailable')
      .map((e) => deviceName(devices[e.entity_id]) ?? name(e)),
  );
  if (offline.size) facts.push({ key: 'offline', icon: 'wifi.slash', tint: RED, label: `${offline.size} offline`, open: '/status' });

  const updates = byDomain(entities, 'update').filter((e) => e.state === 'on').length;
  if (updates) facts.push({ key: 'updates', icon: 'arrow.down.circle', tint: '#0A84FF', label: `${updates} ${updates === 1 ? 'update' : 'updates'}`, open: '/status' });

  if (!facts.length) return null;
  return (
    <View style={styles.row}>
      {facts.map((f) => (
        <Pressable
          key={f.key}
          accessibilityRole={f.open ? 'button' : 'text'}
          disabled={!f.open}
          onPress={() => f.open && router.navigate(f.open)}
          style={({ pressed }) => [styles.pill, { backgroundColor: theme.backgroundElement, borderColor: theme.backgroundSelected }, pressed && styles.pressed]}>
          <SymbolView name={f.icon} size={12} tintColor={f.tint} />
          <ThemedText type="small" style={styles.label} numberOfLines={1}>
            {f.label}
          </ThemedText>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
  },
  label: { fontWeight: '600', fontSize: 13 },
  pressed: { opacity: 0.6 },
});
