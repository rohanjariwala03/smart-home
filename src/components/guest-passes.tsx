import { fetch } from 'expo/fetch';
import { useCallback, useEffect, useState } from 'react';
import { Alert, Pressable, ScrollView, Share, StyleSheet, TextInput, View } from 'react-native';

import { Chip } from '@/components/chip';
import { Modal } from '@/components/modal';
import { Card } from '@/components/screen';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { isDemo } from '@/demo';
import { name as nameOf, useHA, type Creds } from '@/ha';
import { useTheme } from '@/hooks/use-theme';
import { KEYED } from '@/pro';
import { auth } from '@/vision';

// Guest passes, kept by the Kestrel push integration in Home Assistant (guests.py in ha-kestrel-push). Making them is
// Kestrel Pro, and it's the integration that knows (a license key in its Configure), so the apps sell nothing.
const PASSES = '/api/smarthome_push/guests';
const DOMAINS = ['lock', 'cover', 'light', 'switch', 'fan', 'input_boolean', 'scene', 'script']; // what a guest may use
const LENGTHS: [number, string][] = [
  [4, '4 hours'],
  [24, '1 day'],
  [72, '3 days'],
  [168, '1 week'],
];

type Pass = { id: string; name: string; entities: string[]; expires: string };

const until = (iso: string) => new Date(iso).toLocaleString([], { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });

async function api<T>(creds: Creds, path: string, init?: { method: string; body?: object }): Promise<T> {
  const r = await fetch(`${creds.url}${path}`, {
    method: init?.method ?? 'GET',
    headers: { ...auth(creds), 'Content-Type': 'application/json' },
    body: init?.body ? JSON.stringify(init.body) : undefined,
  });
  if (r.status === 404 || r.status === 405) throw new Error('missing');
  if (r.status === 403) throw new Error('Only a Home Assistant administrator can make guest passes.');
  if (!r.ok) throw new Error(((await r.json().catch(() => ({}))) as { message?: string }).message ?? `Home Assistant returned ${r.status}`);
  return (await r.json()) as T;
}

/** Settings card: the live passes, revoking them, and making one. */
export function GuestPasses() {
  const { creds } = useHA();
  const [fetched, setPasses] = useState<Pass[] | null>(); // null: the integration (or its guest passes) isn't there
  const [canCreate, setCanCreate] = useState(true); // integrations before 1.3 don't say: they allow it
  const passes = isDemo(creds) ? [] : fetched;
  const [making, setMaking] = useState(false);

  const refresh = useCallback(() => {
    if (!creds) return;
    if (isDemo(creds)) return; // nothing to ask: the sheet still shows how it works
    api<{ passes: Pass[]; can_create?: boolean }>(creds, PASSES).then(
      (r) => (setPasses(r.passes), setCanCreate(r.can_create !== false)),
      (e: Error) => (e.message === 'missing' ? setPasses(null) : setPasses([])),
    );
  }, [creds]);
  useEffect(refresh, [refresh]);

  const revoke = (p: Pass) =>
    Alert.alert(`End ${p.name}’s pass?`, 'Their link stops working right away.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'End pass',
        style: 'destructive',
        onPress: () => creds && api(creds, `${PASSES}/${p.id}`, { method: 'DELETE' }).then(refresh, (e: Error) => Alert.alert(e.message)),
      },
    ]);

  return (
    <Card>
      <ThemedText type="smallBold">Guest passes</ThemedText>
      <ThemedText type="small" themeColor="textSecondary">
        {passes === null
          ? 'Guest passes need Kestrel push 1.1 or newer in Home Assistant: open HACS, find Kestrel push and update it.'
          : 'Send a cleaner, dog walker or guest a link that works only the devices you pick, until it ends. They don’t need the app or a login.'}
      </ThemedText>
      {passes && !canCreate && (
        <ThemedText type="small" themeColor="textSecondary">
          {KEYED
            ? 'Making new passes needs Kestrel Pro in Home Assistant: paste your license key in Settings › Devices & services › Kestrel push › Configure.'
            : 'Making new passes is turned off in Kestrel push.'}
        </ThemedText>
      )}
      {passes?.map((p) => (
        <View key={p.id} style={styles.row}>
          <View style={styles.flex}>
            <ThemedText>{p.name}</ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              Until {until(p.expires)} · {p.entities.length} device{p.entities.length === 1 ? '' : 's'}
            </ThemedText>
          </View>
          <Chip icon="xmark.circle" label="End" onPress={() => revoke(p)} />
        </View>
      ))}
      {passes !== null && canCreate && (
        <View style={styles.chips}>
          <Chip
            icon="plus"
            label="New guest pass"
            disabled={!creds}
            onPress={() => setMaking(true)}
          />
        </View>
      )}
      {making && creds && (
        <NewPass
          creds={creds}
          onClose={(made) => {
            setMaking(false);
            if (made) refresh();
          }}
        />
      )}
    </Card>
  );
}

function NewPass({ creds, onClose }: { creds: Creds; onClose: (made: boolean) => void }) {
  const { entities, areas } = useHA();
  const theme = useTheme();
  const [guest, setGuest] = useState('');
  const [hours, setHours] = useState(24);
  const [picked, setPicked] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  // By room, locks and doors first: those are what a guest usually needs.
  const usable = Object.values(entities)
    .filter((e) => DOMAINS.includes(e.entity_id.split('.')[0]) && !e.attributes.entity_category)
    .sort((a, b) => DOMAINS.indexOf(a.entity_id.split('.')[0]) - DOMAINS.indexOf(b.entity_id.split('.')[0]) || nameOf(a).localeCompare(nameOf(b)));
  const rooms = [...new Set(usable.map((e) => areas[e.entity_id] ?? 'Other'))].sort((a, b) => (a === 'Other' ? 1 : b === 'Other' ? -1 : a.localeCompare(b)));
  const toggle = (id: string) => setPicked((now) => (now.includes(id) ? now.filter((x) => x !== id) : [...now, id]));

  const make = async () => {
    if (isDemo(creds))
      return Alert.alert('This is the demo house', 'Guest passes are made by your own Home Assistant. Sign in to it in Settings to send one.');
    setBusy(true);
    try {
      const made = await api<Pass & { url: string; home_only: boolean }>(creds, PASSES, {
        method: 'POST',
        body: { name: guest.trim(), entities: picked, hours },
      });
      const share = () =>
        Share.share({
          message: `Hi ${made.name}, here’s your pass for our home: ${made.url}\nIt works until ${until(made.expires)}.`,
        }).finally(() => onClose(true));
      if (made.home_only)
        Alert.alert(
          'This link only works on your home Wi-Fi',
          'Home Assistant has no address for away from home. Turn on Home Assistant Cloud, or set an external URL in Settings › System › Network, then make a new pass.',
          [{ text: 'Share anyway', onPress: () => void share() }],
        );
      else await share();
    } catch (e) {
      Alert.alert('Couldn’t make the pass', e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal visible animationType="slide" presentationStyle="pageSheet" onRequestClose={() => onClose(false)}>
      <ThemedView style={styles.flex}>
        <View style={styles.header}>
          <ThemedText type="subtitle">New guest pass</ThemedText>
          <View style={styles.flex} />
          <Pressable accessibilityRole="button" onPress={() => onClose(false)} hitSlop={12}>
            <ThemedText type="linkPrimary">Cancel</ThemedText>
          </Pressable>
        </View>
        <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
          <TextInput
            value={guest}
            onChangeText={setGuest}
            placeholder="Who is it for? e.g. Sam"
            placeholderTextColor={theme.textSecondary}
            maxLength={40}
            autoCapitalize="words"
            style={[styles.input, { color: theme.text, backgroundColor: theme.backgroundElement }]}
          />
          <ThemedText type="smallBold">For</ThemedText>
          <View style={styles.chips}>
            {LENGTHS.map(([h, label]) => (
              <Chip key={h} label={label} selected={hours === h} onPress={() => setHours(h)} />
            ))}
          </View>
          <ThemedText type="smallBold">What they can use</ThemedText>
          {!usable.length && (
            <ThemedText type="small" themeColor="textSecondary">
              No locks, doors, lights, switches or scenes yet.
            </ThemedText>
          )}
          {rooms.map((room) => (
            <View key={room} style={styles.room}>
              <ThemedText type="small" themeColor="textSecondary">
                {room}
              </ThemedText>
              <View style={styles.chips}>
                {usable
                  .filter((e) => (areas[e.entity_id] ?? 'Other') === room)
                  .map((e) => (
                    <Chip key={e.entity_id} label={nameOf(e)} selected={picked.includes(e.entity_id)} onPress={() => toggle(e.entity_id)} />
                  ))}
              </View>
            </View>
          ))}
          <View style={styles.chips}>
            <Chip
              icon="square.and.arrow.up"
              label={busy ? 'Making the pass…' : 'Make and share the link'}
              selected
              disabled={busy || !guest.trim() || !picked.length}
              onPress={() => void make()}
            />
          </View>
          <ThemedText type="small" themeColor="textSecondary">
            The link is the key, so share it only with them. Thermostats, alarms and cameras are never on a pass.
          </ThemedText>
        </ScrollView>
      </ThemedView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', padding: Spacing.three },
  body: { paddingHorizontal: Spacing.three, paddingBottom: Spacing.six, gap: Spacing.three },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  room: { gap: Spacing.one },
  input: { fontSize: 16, padding: Spacing.three, borderRadius: 12 },
});
