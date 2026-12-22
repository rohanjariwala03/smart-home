import type { HassEntity } from 'home-assistant-js-websocket';
import * as SecureStore from 'expo-secure-store';
import { useEffect, useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';

import { Chip } from '@/components/chip';
import { Card } from '@/components/screen';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { name, unavailable, useHA } from '@/ha';
import { useTheme } from '@/hooks/use-theme';
import { showPro, SOLD_HERE, usePro } from '@/pro';

type Stat = { start: number; change?: number };

const kwh = (n: number) => `${n < 10 ? n.toFixed(2) : n.toFixed(1)} kWh`;

/**
 * Live power (W) and energy used per day (kWh) for devices that measure it, e.g. a Kasa plug with energy
 * monitoring. Daily use comes from HA's long-term statistics, the same numbers as HA's Energy dashboard.
 */
export function EnergyCard() {
  const { conn, entities } = useHA();
  const theme = useTheme();
  const sensors = Object.values(entities).filter((e) => e.entity_id.startsWith('sensor.'));
  const power = sensors.filter((e) => e.attributes.device_class === 'power' && !unavailable(e));
  const energy = sensors.filter((e) => e.attributes.device_class === 'energy' && e.attributes.state_class);
  const ids = energy.map((e) => e.entity_id).sort().join();
  const [stats, setStats] = useState<Record<string, Stat[]>>({});

  useEffect(() => {
    if (!conn || !ids) return;
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    start.setDate(start.getDate() - 6);
    conn
      .sendMessagePromise<Record<string, Stat[]>>({
        type: 'recorder/statistics_during_period',
        start_time: start.toISOString(),
        statistic_ids: ids.split(','),
        period: 'day',
        types: ['change'],
        units: { energy: 'kWh' },
      })
      .then(setStats, () => {});
  }, [conn, ids]);

  if (!power.length && !energy.length)
    return (
      <Card>
        <ThemedText type="smallBold">Energy</ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          None of your devices measure power. A plug with energy monitoring (e.g. Kasa KP125M or EP25) shows its live watts and
          daily kWh here once it’s added.
        </ThemedText>
      </Card>
    );

  const midnight = new Date();
  midnight.setHours(0, 0, 0, 0);
  const days = Array.from({ length: 7 }, (_, i) => midnight.getTime() - (6 - i) * 864e5);
  const perDay = (id: string) => days.map((d) => (stats[id] ?? []).find((s) => sameDay(s.start, d))?.change ?? 0);
  const totals = days.map((_, i) => energy.reduce((sum, e) => sum + perDay(e.entity_id)[i], 0));
  const max = Math.max(...totals, 0.1);
  const watts = power.reduce((sum, e) => sum + (Number(e.state) || 0), 0);

  return (
    <Card>
      <ThemedText type="smallBold">Energy</ThemedText>
      {power.length > 0 && <ThemedText type="subtitle">{Math.round(watts)} W now</ThemedText>}
      {energy.length > 0 && (
        <>
          <ThemedText>{kwh(totals[6])} today</ThemedText>
          <View style={styles.bars}>
            {totals.map((t, i) => (
              <View key={days[i]} style={styles.barCol}>
                <View style={[styles.barTrack, { backgroundColor: theme.backgroundSelected }]}>
                  <View style={[styles.bar, { height: `${(t / max) * 100}%` }]} />
                </View>
                <ThemedText type="small" themeColor="textSecondary">
                  {new Date(days[i]).toLocaleDateString([], { weekday: 'narrow' })}
                </ThemedText>
              </View>
            ))}
          </View>
          <ThemedText type="small" themeColor="textSecondary">
            Last 7 days: {kwh(totals.reduce((a, b) => a + b, 0))}
          </ThemedText>
          <EnergyBill ids={ids.split(',')} />
        </>
      )}
      {[...power, ...energy].map((e: HassEntity) => (
        <View key={e.entity_id} style={styles.row}>
          <ThemedText style={styles.flex} numberOfLines={1}>{name(e)}</ThemedText>
          <ThemedText themeColor="textSecondary">
            {e.attributes.device_class === 'power'
              ? `${Math.round(Number(e.state) || 0)} ${e.attributes.unit_of_measurement ?? 'W'}`
              : `${kwh(perDay(e.entity_id)[6])} today`}
          </ThemedText>
        </View>
      ))}
    </Card>
  );
}

type Prefs = {
  energy_sources?: { type: string; flow_from?: { stat_energy_from: string; entity_energy_price?: string | null; number_energy_price?: number | null }[] }[];
};

const PRICE = 'energy-price';

/**
 * Pro: this month's cost so far, where the month is heading, and the devices that cost the most. The price per kWh
 * is the one in Home Assistant's Energy dashboard (a fixed price or a price sensor), else one typed here. With a
 * grid meter in the Energy dashboard the total is the meter's; otherwise it's the sum of the devices.
 */
function EnergyBill({ ids }: { ids: string[] }) {
  const { conn, entities } = useHA();
  const { pro } = usePro();
  const theme = useTheme();
  const [prefs, setPrefs] = useState<Prefs>();
  const [currency, setCurrency] = useState('USD');
  const [month, setMonth] = useState<Record<string, Stat[]>>({});
  const [typed, setTyped] = useState<string>();
  const [draft, setDraft] = useState('');

  useEffect(() => void SecureStore.getItemAsync(PRICE).then((v) => setTyped(v ?? '')), []);
  useEffect(() => {
    if (!conn || !pro) return;
    conn.sendMessagePromise<Prefs>({ type: 'energy/get_prefs' }).then(setPrefs, () => setPrefs({}));
    conn.sendMessagePromise<{ currency?: string }>({ type: 'get_config' }).then((c) => c.currency && setCurrency(c.currency), () => {});
  }, [conn, pro]);

  const grid = prefs?.energy_sources?.find((s) => s.type === 'grid')?.flow_from?.[0];
  const all = [...ids, ...(grid ? [grid.stat_energy_from] : [])].sort().join();
  useEffect(() => {
    if (!conn || !pro || !prefs) return;
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    start.setDate(1);
    conn
      .sendMessagePromise<Record<string, Stat[]>>({
        type: 'recorder/statistics_during_period',
        start_time: start.toISOString(),
        statistic_ids: all.split(','),
        period: 'month',
        types: ['change'],
        units: { energy: 'kWh' },
      })
      .then(setMonth, () => {});
  }, [conn, pro, prefs, all]);

  if (!pro && !SOLD_HERE) return null;
  if (!pro)
    return (
      <View style={styles.chips}>
        <Chip icon="dollarsign.circle" label="See your energy bill" onPress={() => showPro('See what your energy costs each month')} />
      </View>
    );

  const used = (id: string) => (month[id] ?? []).reduce((sum, s) => sum + (s.change ?? 0), 0);
  const fromHA = grid?.number_energy_price ?? (grid?.entity_energy_price ? Number(entities[grid.entity_energy_price]?.state) : NaN);
  const price = Number.isFinite(fromHA) && fromHA > 0 ? fromHA : Number(typed);
  const money = (n: number) => n.toLocaleString([], { style: 'currency', currency });

  if (!(price > 0))
    return (
      <View style={styles.row}>
        <TextInput
          value={draft}
          onChangeText={setDraft}
          placeholder="Price per kWh, e.g. 0.13"
          keyboardType="decimal-pad"
          style={[styles.flex, styles.input, { color: theme.text }]}
        />
        <Chip
          label="Save"
          disabled={!(Number(draft) > 0)}
          onPress={() => SecureStore.setItemAsync(PRICE, draft).then(() => setTyped(draft))}
        />
      </View>
    );

  const total = grid ? used(grid.stat_energy_from) : ids.reduce((sum, id) => sum + used(id), 0);
  const today = new Date();
  const days = new Date(today.getFullYear(), today.getMonth() + 1, 0).getDate();
  const projected = (total / (today.getDate() - 1 + today.getHours() / 24 || 1)) * days;
  const top = ids
    .map((id) => [id, used(id)] as const)
    .filter(([, k]) => k > 0)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3);

  return (
    <View style={styles.bill}>
      <ThemedText type="smallBold">
        This month: {money(total * price)} so far, about {money(projected * price)} by the end
      </ThemedText>
      {top.map(([id, k]) => (
        <View key={id} style={styles.row}>
          <ThemedText style={styles.flex} numberOfLines={1}>
            {entities[id] ? name(entities[id]) : id}
          </ThemedText>
          <ThemedText themeColor="textSecondary">
            {money(k * price)} · {Math.round((k / (total || 1)) * 100)}%
          </ThemedText>
        </View>
      ))}
      <ThemedText type="small" themeColor="textSecondary">
        At {money(price)} per kWh{Number.isFinite(fromHA) && fromHA > 0 ? ', from Home Assistant’s Energy dashboard' : ''}.
      </ThemedText>
    </View>
  );
}

const sameDay = (a: number, b: number) => new Date(a).toDateString() === new Date(b).toDateString();

const styles = StyleSheet.create({
  flex: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  bars: { flexDirection: 'row', gap: Spacing.two, height: 90 },
  barCol: { flex: 1, alignItems: 'center', gap: 4 },
  barTrack: { flex: 1, width: '100%', borderRadius: 6, justifyContent: 'flex-end', overflow: 'hidden' },
  bar: { width: '100%', backgroundColor: '#30D158', borderRadius: 6 },
  bill: { gap: Spacing.two, marginTop: Spacing.two },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  input: { fontSize: 16, paddingVertical: 8 },
});
