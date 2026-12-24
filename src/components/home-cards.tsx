import { router } from 'expo-router';
import type { HassEntity } from 'home-assistant-js-websocket';
import { useEffect, useState } from 'react';
import { Linking, Pressable, StyleSheet, View } from 'react-native';

import { binaries } from '@/automations';
import { Chip } from '@/components/chip';
import { ALARM_STATE, armModes, armOrDisarm } from '@/components/device-tile';
import { Card } from '@/components/screen';
import { SymbolView, type SFSymbol } from '@/components/symbol';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { isDemo } from '@/demo';
import { byDomain, camerasOf, name, unavailable, useHA } from '@/ha';
import { useTheme } from '@/hooks/use-theme';
import { useDiscovered } from '@/setup';

const GREEN = '#30D158';
const AMBER = '#FF9F0A';
const RED = '#FF453A';

const list = (names: string[]) => (names.length <= 2 ? names.join(' and ') : `${names.length}`);

/**
 * The house's security in one card: the alarm (Home, Away, Off right here), locks, open doors and windows, and how
 * many cameras watch. Only for a house with an alarm or a lock.
 */
export function SecurityCard() {
  const { entities, devices, call } = useHA();
  const theme = useTheme();
  // As the Devices tab: Blink's sync modules arm from Cameras, so they're not "the alarm".
  const alarm = byDomain(entities, 'alarm_control_panel').find(
    (e) => devices[e.entity_id] && devices[e.entity_id].manufacturer !== 'Blink' && !unavailable(e),
  );
  const locks = byDomain(entities, 'lock').filter((e) => !unavailable(e));
  if (!alarm && !locks.length) return null;

  const unlocked = locks.filter((e) => e.state !== 'locked');
  const open = [
    ...['window', 'door', 'garage_door', 'opening'].flatMap((cls) => binaries(entities, cls)).filter((e) => e.state === 'on'),
    ...byDomain(entities, 'cover').filter((e) => ['garage', 'door', 'gate'].includes(String(e.attributes.device_class)) && ['open', 'opening'].includes(e.state)),
  ];
  const cameras = camerasOf(entities, devices).length;
  const triggered = alarm?.state === 'triggered';
  const tone = triggered ? RED : unlocked.length || open.length ? AMBER : GREEN;
  const headline = alarm ? (ALARM_STATE[alarm.state] ?? alarm.state) : unlocked.length ? `${list(unlocked.map(name))} unlocked` : 'All locked';
  const details = [
    locks.length && alarm && (unlocked.length ? `${list(unlocked.map(name))} unlocked` : locks.length === 1 ? 'Door locked' : 'Doors locked'),
    open.length ? `${list(open.map(name))} open` : 'Windows and doors closed',
    cameras && `${cameras} ${cameras === 1 ? 'camera' : 'cameras'}`,
  ].filter(Boolean);

  return (
    <Card>
      <Pressable accessibilityRole="button" accessibilityHint="Opens Status" onPress={() => router.navigate('/status')} style={styles.head}>
        <View style={[styles.badge, { backgroundColor: `${tone}26` }]}>
          <SymbolView name={triggered || open.length || unlocked.length ? 'shield.lefthalf.filled' : 'checkmark.shield.fill'} size={18} tintColor={tone} />
        </View>
        <View style={styles.flex}>
          <ThemedText type="small" themeColor="textSecondary">Security</ThemedText>
          <ThemedText type="subtitle" style={styles.headline} numberOfLines={1}>{headline}</ThemedText>
        </View>
        <SymbolView name="chevron.right" size={13} tintColor={theme.textSecondary} />
      </Pressable>
      <ThemedText type="small" themeColor="textSecondary">{details.join(' · ')}</ThemedText>
      <View style={styles.chips}>
        {alarm && (
          <>
            {armModes(alarm).map(([, service, label]) => (
              <Chip
                key={service}
                icon="shield.lefthalf.filled"
                label={label}
                selected={alarm.state === service.replace('alarm_arm_', 'armed_')}
                onPress={() => void armOrDisarm(alarm, service, call)}
              />
            ))}
            <Chip icon="shield.slash" label="Off" selected={alarm.state === 'disarmed'} onPress={() => void armOrDisarm(alarm, 'alarm_disarm', call)} />
          </>
        )}
        {unlocked.length > 0 && (
          <Chip icon="lock.fill" label={unlocked.length === 1 ? 'Lock' : 'Lock all'} onPress={() => void call('lock', 'lock', { entity_id: unlocked.map((e) => e.entity_id) })} />
        )}
      </View>
    </Card>
  );
}

const PLACE: Record<string, string> = { home: 'Home', not_home: 'Away' };

/** Who's home and where everyone else is (a zone's name), with each phone's battery from the Companion app. */
export function PeopleCard() {
  const { entities, devices } = useHA();
  const theme = useTheme();
  const people = byDomain(entities, 'person').filter((e) => !unavailable(e));
  if (!people.length) return null;

  const cells = byDomain(entities, 'sensor').filter((e) => e.attributes.device_class === 'battery' && !unavailable(e));
  // The phone's battery: a battery sensor on the same device as one of the person's trackers.
  const phone = (p: HassEntity) => {
    for (const t of (p.attributes.device_trackers as string[] | undefined) ?? []) {
      const id = devices[t]?.id;
      const cell = id && cells.find((s) => devices[s.entity_id]?.id === id);
      if (cell && Number.isFinite(Number(cell.state))) return Number(cell.state);
    }
  };
  const home = people.filter((p) => p.state === 'home').length;

  return (
    <Card>
      <View style={styles.title}>
        <ThemedText type="smallBold">People</ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          {home === people.length ? (people.length === 1 ? 'Home' : 'Everyone home') : `${home} of ${people.length} home`}
        </ThemedText>
      </View>
      <View style={styles.people}>
        {people.map((p) => {
          const at = p.state === 'home';
          const battery = phone(p);
          return (
            <View key={p.entity_id} style={styles.person} accessible accessibilityLabel={`${name(p)}, ${PLACE[p.state] ?? p.state}${battery === undefined ? '' : `, phone ${battery}%`}`}>
              <View style={[styles.avatar, { backgroundColor: theme.backgroundSelected, borderColor: at ? GREEN : 'transparent' }]}>
                <ThemedText type="smallBold">{name(p).slice(0, 1).toUpperCase()}</ThemedText>
              </View>
              <View style={styles.flex}>
                <ThemedText type="smallBold" numberOfLines={1}>{name(p)}</ThemedText>
                <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>{PLACE[p.state] ?? p.state}</ThemedText>
                {battery !== undefined && (
                  <View style={styles.battery}>
                    <View style={[styles.bar, { backgroundColor: theme.backgroundSelected }]}>
                      <View style={[styles.fill, { width: `${Math.max(4, Math.min(100, battery))}%`, backgroundColor: battery < 20 ? RED : battery < 40 ? AMBER : GREEN }]} />
                    </View>
                    <ThemedText type="small" themeColor="textSecondary" style={styles.percent}>{Math.round(battery)}%</ThemedText>
                  </View>
                )}
              </View>
            </View>
          );
        })}
      </View>
    </Card>
  );
}

type Notice = { key: string; icon: SFSymbol; tint: string; title: string; message?: string; open?: () => void; dismiss?: () => void };
type Persistent = { notification_id: string; title?: string; message: string };
// HA's own discovery and reconfigure notes repeat what "new devices found" says.
const SKIP = ['config_entry_discovery', 'config_entry_reconfigure'];
// Markdown links and bold read as clutter in a two-line preview.
const plain = (md: string) => md.replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/[*_`#]/g, '').trim();

/**
 * Home Assistant's notifications (dismiss here), devices it found waiting to be set up, and Repairs. Hidden when
 * there's nothing; discovery and Repairs need an admin login, so other logins just see notifications.
 */
export function Notices() {
  const { conn, creds, call } = useHA();
  const theme = useTheme();
  const discovered = Object.values(useDiscovered());
  const [notes, setNotes] = useState<Record<string, Persistent>>({});
  const [repairs, setRepairs] = useState(0);
  const [demoNote, setDemoNote] = useState(true);

  useEffect(() => {
    if (!conn) return;
    let cancelled = false;
    let unsub: (() => Promise<void>) | undefined;
    conn
      .subscribeMessage<{ type: 'current' | 'added' | 'updated' | 'removed'; notifications: Record<string, Persistent> }>(
        (m) =>
          setNotes((prev) => {
            const next = m.type === 'current' ? {} : { ...prev };
            for (const [id, n] of Object.entries(m.notifications)) {
              if (m.type === 'removed') delete next[id];
              else next[id] = n;
            }
            return next;
          }),
        { type: 'persistent_notification/subscribe' },
      )
      .then(
        (u) => {
          if (cancelled) u();
          else unsub = u;
        },
        () => {},
      );
    conn
      .sendMessagePromise<{ issues: { ignored: boolean; dismissed_version: string | null }[] }>({ type: 'repairs/list_issues' })
      .then((r) => !cancelled && setRepairs(r.issues.filter((i) => !i.ignored && !i.dismissed_version).length), () => {});
    return () => {
      cancelled = true;
      unsub?.();
    };
  }, [conn]);

  const items: Notice[] = [];
  if (isDemo(creds) && demoNote)
    items.push({
      key: 'demo',
      icon: 'sparkle.magnifyingglass',
      tint: theme.tint,
      title: 'Hue Bridge found on your network',
      message: 'Set it up in Settings › Devices to add its lights.',
      dismiss: () => setDemoNote(false),
    });
  if (discovered.length) {
    const names = discovered.map((f) => f.title);
    items.push({
      key: 'discovered',
      icon: 'sparkle.magnifyingglass',
      tint: theme.tint,
      title: discovered.length === 1 ? `${names[0]} found on your network` : `${discovered.length} new devices found`,
      message: 'Set up in Settings › Devices.',
      open: () => router.navigate('/settings'),
    });
  }
  if (repairs && creds?.url)
    items.push({
      key: 'repairs',
      icon: 'wrench.and.screwdriver',
      tint: AMBER,
      title: `${repairs} ${repairs === 1 ? 'repair' : 'repairs'} in Home Assistant`,
      message: 'Things Home Assistant needs you to fix or confirm.',
      open: () => void Linking.openURL(`${creds.url}/config/repairs`),
    });
  for (const n of Object.values(notes))
    if (!SKIP.includes(n.notification_id))
      items.push({
        key: n.notification_id,
        icon: 'bell.fill',
        tint: '#0A84FF',
        title: plain(n.title || 'Home Assistant'),
        message: plain(n.message),
        dismiss: () => void call('persistent_notification', 'dismiss', { notification_id: n.notification_id }),
      });

  if (!items.length) return null;
  return (
    <View style={styles.notices}>
      {items.map((n) => (
        // Not a disabled Pressable when it doesn't open: that would disable its × too.
        <Pressable
          key={n.key}
          accessibilityRole={n.open ? 'button' : undefined}
          onPress={n.open}
          style={({ pressed }) => [styles.notice, { backgroundColor: theme.backgroundElement, borderColor: theme.backgroundSelected, boxShadow: theme.shadow }, pressed && !!n.open && styles.pressed]}>
          <View style={[styles.badge, styles.small, { backgroundColor: `${n.tint}26` }]}>
            <SymbolView name={n.icon} size={14} tintColor={n.tint} />
          </View>
          <View style={styles.flex}>
            <ThemedText type="smallBold" numberOfLines={1}>{n.title}</ThemedText>
            {!!n.message && <ThemedText type="small" themeColor="textSecondary" numberOfLines={2}>{n.message}</ThemedText>}
          </View>
          {n.dismiss ? (
            <Pressable accessibilityRole="button" accessibilityLabel={`Dismiss ${n.title}`} hitSlop={12} onPress={n.dismiss}>
              <SymbolView name="xmark" size={12} tintColor={theme.textSecondary} />
            </Pressable>
          ) : (
            <SymbolView name="chevron.right" size={13} tintColor={theme.textSecondary} />
          )}
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  badge: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  small: { width: 30, height: 30, borderRadius: 15 },
  headline: { fontSize: 22, lineHeight: 28 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  title: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  people: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.three },
  person: { flexDirection: 'row', alignItems: 'center', gap: 10, flexBasis: 140, flexGrow: 1 },
  avatar: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', borderWidth: 2 },
  battery: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2 },
  bar: { flex: 1, height: 4, borderRadius: 2, overflow: 'hidden', maxWidth: 70 },
  fill: { height: 4, borderRadius: 2 },
  percent: { fontSize: 11, lineHeight: 14 },
  notices: { gap: Spacing.two },
  notice: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 14, borderWidth: StyleSheet.hairlineWidth },
  pressed: { opacity: 0.6 },
});
