import type { Connection } from 'home-assistant-js-websocket';
import { useEffect, useState } from 'react';
import { Alert, Linking, Platform, Share, StyleSheet, TextInput, View } from 'react-native';

import { findHomeAssistant, localNetworkDenied, type FoundHA } from '../../modules/ha-discovery';

import type { SFSymbol } from '@/components/symbol';
import { ACCENTS, setAccent, setLook, useAccent, useLook, type Accent, type Look } from '@/appearance';
import { AddDeviceSheet, DiscoveredList, type SheetStart } from '@/components/add-device';
import { AnnounceSettings } from '@/components/announce-settings';
import { Chip } from '@/components/chip';
import { REFRESH_CHOICES, useCameraRefresh } from '@/components/camera-strip';
import { YourDevices } from '@/components/remove-devices';
import { GuestPasses } from '@/components/guest-passes';
import { Card, Disclosure, Screen } from '@/components/screen';
import { park, removeHome, useHomes } from '@/homes';
import { KEYED, manage, showPro, SOLD_HERE, usePro } from '@/pro';
import { store } from '../../modules/store';
import { ThemedText } from '@/components/themed-text';
import { WallSetting } from '@/components/wall';
import { DEVICE, Spacing } from '@/constants/theme';
import { DEMO_FAVOURITES, isDemo, setDemo } from '@/demo';
import { useFavourites } from '@/favourites';
import { listGovee, useGoveeKey } from '@/govee';
import { useHA } from '@/ha';
import { signIn } from '@/sign-in';
import { useTheme } from '@/hooks/use-theme';

export default function SettingsScreen() {
  const { creds, saved, away, conn, status, error, entities, save, signOut } = useHA();
  const homes = useHomes(); // signing out of one of several homes keeps the others' alerts
  const demo = isDemo(creds);
  const { favourites, save: saveFavourites } = useFavourites();
  const exitDemo = () => {
    // Drop the demo's pins unless the person added their own.
    if (favourites?.every((f) => DEMO_FAVOURITES.includes(f))) saveFavourites([]);
    setDemo(false);
  };
  const theme = useTheme();
  const [draftUrl, setUrl] = useState<string>();
  const url = draftUrl ?? saved?.url ?? '';
  const [draftRemote, setRemote] = useState<string>();
  const remote = draftRemote ?? saved?.remote ?? '';
  const [token, setToken] = useState('');
  const [signing, setSigning] = useState<string>();
  const [found, setFound] = useState<FoundHA[]>();
  const look = () => findHomeAssistant().then(setFound, () => setFound([]));
  const search = () => {
    setFound(undefined);
    look();
  };
  useEffect(() => void look(), []);
  const [sheet, setSheet] = useState<SheetStart>();
  const input = [styles.input, { color: theme.text, borderColor: theme.textSecondary }];

  const trimmedUrl = url.trim().replace(/\/+$/, '');
  const nextToken = token.trim() || saved?.token || '';
  const trimmedRemote = remote.trim().replace(/\/+$/, '') || undefined;
  const urlOk = /^https?:\/\/.+/.test(trimmedUrl) && (!trimmedRemote || /^https?:\/\/.+/.test(trimmedRemote));
  const addressesChanged = !!saved && !demo && (trimmedUrl !== saved.url || trimmedRemote !== saved.remote);
  const valid = urlOk && nextToken.length > 0;
  const ready = status === 'ready' && !demo;

  // Until it's set up, connecting comes first.
  const haCard = (
    <Card>
      <ThemedText type="smallBold">Home Assistant</ThemedText>
      <ThemedText type="small" themeColor="textSecondary">
        {demo ? 'Demo house: sample devices, nothing real is changed' : ready ? `Connected${away ? ' away from home' : ''} · ${conn?.haVersion ?? ''} · ${Object.keys(entities).length} entities` : status === 'no-config' ? 'Not set up yet' : `${status}${error ? ` (${error})` : ''}`}
      </ThemedText>
      <Disclosure title="Address & sign-in" summary={saved?.url || undefined} initiallyOpen={!creds || demo}>
        <TextInput
          style={input}
          value={url}
          onChangeText={setUrl}
          placeholder="http://192.168.x.x:8123"
          placeholderTextColor={theme.textSecondary}
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="url"
        />
        <View style={styles.chips}>
          {found?.map((h) => (
            <Chip
              key={h.url}
              icon="house.fill"
              label={`${h.name} · ${h.url.replace(/^https?:\/\//, '')}`}
              selected={h.url.replace(/\/+$/, '') === trimmedUrl}
              onPress={() => setUrl(h.url)}
            />
          ))}
          <Chip
            icon="magnifyingglass"
            label={!found ? 'Looking on this Wi-Fi…' : found.length ? 'Search again' : 'None found · Search again'}
            disabled={!found}
            onPress={search}
          />
        </View>
        <TextInput
          style={input}
          value={remote}
          onChangeText={setRemote}
          placeholder="Away address (optional)"
          placeholderTextColor={theme.textSecondary}
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="url"
        />
        <ThemedText type="small" themeColor="textSecondary">
          Away address: the one that works outside your home, e.g. https://xxxx.ui.nabu.casa. The app uses the home
          address whenever it answers and switches by itself when you leave or come back.
        </ThemedText>
        {addressesChanged && (
          <View style={styles.chips}>
            <Chip icon="checkmark" label="Save addresses" disabled={!urlOk} onPress={() => save({ ...saved, url: trimmedUrl, remote: trimmedRemote })} />
          </View>
        )}
        <View style={styles.chips}>
          <Chip
            icon="person.crop.circle.badge.checkmark"
            label={signing === 'Signing in…' ? signing : 'Sign in with Home Assistant'}
            selected
            disabled={!urlOk || signing === 'Signing in…'}
            onPress={async () => {
              setSigning('Signing in…');
              try {
                const next = await signIn(trimmedUrl);
                if (next) await save({ url: trimmedUrl, token: next, remote: trimmedRemote });
                setSigning(undefined);
              } catch (e: any) {
                setSigning(
                  (await localNetworkDenied(trimmedUrl))
                    ? 'Couldn’t sign in: iOS is blocking Kestrel from your home network. Turn on Local Network for Kestrel in Settings › Apps › Kestrel, then try again.'
                    : `Couldn’t sign in: ${e?.message ?? e}`,
                );
              }
            }}
          />
        </View>
        {signing && signing !== 'Signing in…' && <ThemedText type="small">{signing}</ThemedText>}
        {!creds && (
          <View style={styles.chips}>
            <Chip icon="sparkles" label="Try the demo house" onPress={() => setDemo(true)} />
          </View>
        )}
        <ThemedText type="small" themeColor="textSecondary">
          Opens your Home Assistant&apos;s own login page. The app then keeps a long-lived token, listed in your Home
          Assistant profile under Security, where you can revoke it. Home Assistant needs internet access for this
          step; if it has none, paste a token below.
        </ThemedText>
        <Disclosure title="Or paste a token" summary={creds ? 'Token saved' : undefined}>
          <TextInput
            style={input}
            value={token}
            onChangeText={setToken}
            placeholder={creds ? 'Long-lived token (saved; leave blank to keep)' : 'Long-lived access token'}
            placeholderTextColor={theme.textSecondary}
            autoCapitalize="none"
            autoCorrect={false}
            secureTextEntry
          />
          <View style={styles.chips}>
            <Chip
              icon="link"
              label="Save & connect"
              disabled={!valid}
              onPress={() => {
                save({ url: trimmedUrl, token: nextToken, remote: trimmedRemote });
                setToken('');
              }}
            />
          </View>
          <ThemedText type="small" themeColor="textSecondary">
            Create one in Home Assistant: your profile › Security › Long-lived access tokens.
          </ThemedText>
        </Disclosure>
        <ThemedText type="small" themeColor="textSecondary">
          The token is stored in {Platform.OS === 'android' ? "Android's Keystore" : Platform.OS === 'web' ? 'the macOS Keychain' : 'the iOS Keychain'}. Adding devices needs an
          admin user; for control only, a non-admin user is safer.
        </ThemedText>
        {creds && !demo && (
          <View style={styles.chips}>
            <Chip
              icon="rectangle.portrait.and.arrow.right"
              label="Sign out"
              onPress={() =>
                Alert.alert(
                  'Sign out of Home Assistant?',
                  Platform.OS === 'ios'
                    ? 'Kestrel forgets this Home Assistant and its login on this iPhone, its widgets and your Apple Watch, and stops sending its alerts here. Nothing in Home Assistant changes.'
                    : `Kestrel forgets this Home Assistant and its login on this ${DEVICE}. Nothing in Home Assistant changes.`,
                  [
                    { text: 'Cancel', style: 'cancel' },
                    { text: 'Sign out', style: 'destructive', onPress: () => signOut(homes.length > 0) },
                  ],
                )
              }
            />
          </View>
        )}
      </Disclosure>
      <GoveeSettings />
    </Card>
  );

  // Not set up (shown from Welcome): only signing in makes sense yet.
  if (!creds && !demo)
    return (
      <Screen title="Sign in" readable>
        {haCard}
        <HomesSetting />
      </Screen>
    );

  return (
    <Screen title="Settings" readable>
      {demo && (
        <Card>
          <ThemedText type="smallBold">You&apos;re in the demo house</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            Everything here is made up and lives on this {DEVICE}. Sign in below to use your own Home Assistant.
          </ThemedText>
          <View style={styles.chips}>
            <Chip icon="xmark.circle" label="Leave the demo" onPress={exitDemo} />
          </View>
        </Card>
      )}
      {(!creds || demo) && haCard}
      <Card>
        <ThemedText type="smallBold">Devices</ThemedText>
        <DiscoveredList onSetUp={(flowId) => setSheet({ flowId })} />
        <View style={styles.chips}>
          <Chip icon="plus" label="Add by brand" disabled={!ready} onPress={() => setSheet('brand')} />
          <Chip icon="qrcode" label="Matter pairing code" disabled={!ready} onPress={() => setSheet('matter')} />
        </View>
        <YourDevices />
      </Card>
      {sheet && <AddDeviceSheet start={sheet} onClose={() => setSheet(undefined)} />}

      <AnnounceSettings />

      <WallSetting />

      {!demo && <HomesSetting />}

      <ProSetting />

      <AppearanceSetting />

      <ThemeSetting />
      <CameraRefreshSetting />

      {ready && Platform.OS === 'ios' && (
        <Card>
          <ThemedText type="smallBold">Apple TV</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            Kestrel for Apple TV shows the time, weather, today&apos;s calendar, cameras, scenes and devices on the TV.
            To connect it, make a token here and choose Copy, then on the TV select the token field and paste it with the
            keyboard that pops up on this iPhone.
          </ThemedText>
          <View style={styles.chips}>
            <Chip
              icon="appletv"
              label="Copy a token for Apple TV"
              onPress={() => conn && void tokenForTV(conn)}
            />
          </View>
        </Card>
      )}

      {ready && creds && (
        <Card>
          <ThemedText type="smallBold">Invite family</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            Everyone at home can use Kestrel on their own phone, with their own Home Assistant login: no dashboard to
            build and no shared password.
          </ThemedText>
          <View style={styles.chips}>
            <Chip icon="1.circle" label="Add them in Home Assistant" onPress={() => Linking.openURL(`${creds.url}/config/person`)} />
            <Chip icon="2.circle" label="Send the invite" onPress={() => void Share.share({ message: invite(saved?.remote) })} />
          </View>
        </Card>
      )}

      {(ready || demo) && creds && <GuestPasses />}

      {Platform.OS === 'ios' && (
        <Card>
          <ThemedText type="smallBold">Enjoying Kestrel?</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            A rating on the App Store helps other Home Assistant users find it.
          </ThemedText>
          <View style={styles.chips}>
            <Chip icon="star.fill" label="Rate Kestrel" onPress={() => Linking.openURL(`${APP_STORE}?action=write-review`)} />
          </View>
        </Card>
      )}

      {creds && !demo && haCard}
    </Screen>
  );
}

const APP_STORE = 'https://apps.apple.com/app/id6847658480';

/** Step 1 (People › Add person, with "Allow login") makes the login this asks them to use. */
const invite = (remote?: string) =>
  `I set up Kestrel for our home. Get it free on the App Store: ${APP_STORE}\n\n` +
  'At home on our Wi-Fi, open it, choose our Home Assistant from the list and sign in with the login I made for you.' +
  (remote ? ` Away from home, type this address instead: ${remote}` : '');

/**
 * Makes a long-lived token for the Apple TV app and opens the share sheet (Copy) with it. If the sheet is closed
 * without sharing, the token is deleted again, so unused 10-year tokens don't pile up in Home Assistant.
 */
async function tokenForTV(conn: Connection) {
  // Names must be unique in Home Assistant; local time to the second also tells TVs apart under Security.
  const client_name = `Kestrel Apple TV ${new Date().toLocaleString()}`;
  try {
    const token = await conn.sendMessagePromise<string>({ type: 'auth/long_lived_access_token', client_name, lifespan: 3650 });
    const { action } = await Share.share({ message: token });
    if (action !== Share.dismissedAction) return;
    const tokens = await conn.sendMessagePromise<{ id: string; client_name?: string }[]>({ type: 'auth/refresh_tokens' });
    const made = tokens.find((t) => t.client_name === client_name);
    if (made) await conn.sendMessagePromise({ type: 'auth/delete_refresh_token', refresh_token_id: made.id });
  } catch (e) {
    Alert.alert('Couldn’t make a token', e instanceof Error ? e.message : String(e));
  }
}

const styles = StyleSheet.create({
  input: { borderWidth: 1, borderRadius: 10, padding: Spacing.two, fontSize: 16 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
});

// Optional Govee cloud key: adds scenes, music mode and DreamView to Matter-added Govee lights' settings.
function GoveeSettings() {
  const { key, save } = useGoveeKey();
  const theme = useTheme();
  const [draft, setDraft] = useState('');
  const [note, setNote] = useState<string>();

  const check = async () => {
    const next = draft.trim();
    setNote('Checking…');
    try {
      const n = (await listGovee(next)).length;
      await save(next);
      setDraft('');
      setNote(`Saved. ${n} Govee device${n === 1 ? '' : 's'} found.`);
    } catch (e: any) {
      setNote(`Not saved: ${e?.message ?? e}`);
    }
  };

  return (
    <Disclosure title="Govee cloud key" summary={key ? 'Saved' : 'Not set'}>
      <ThemedText type="small" themeColor="textSecondary">
        Only for Govee lights added over Matter: adds scenes, music mode and DreamView to the light&apos;s settings. Lights
        from the Govee integration in Home Assistant already have them. Get a key in the Govee Home app: Profile →
        Settings → Apply for API Key.
      </ThemedText>
      <TextInput
        style={[styles.input, { color: theme.text, borderColor: theme.textSecondary }]}
        value={draft}
        onChangeText={setDraft}
        placeholder={key ? 'API key saved (enter a new one to replace)' : 'Govee API key'}
        placeholderTextColor={theme.textSecondary}
        autoCapitalize="none"
        autoCorrect={false}
        secureTextEntry
      />
      <View style={styles.chips}>
        <Chip icon="key.fill" label="Save key" disabled={!draft.trim()} onPress={check} />
        {key && (
          <Chip
            icon="trash"
            label="Remove key"
            onPress={() => {
              save(null);
              setNote(undefined);
            }}
          />
        )}
      </View>
      {note && <ThemedText type="small">{note}</ThemedText>}
    </Disclosure>
  );
}

const LOOKS: { key: Look; label: string; icon: SFSymbol }[] = [
  { key: 'system', label: 'System', icon: 'iphone' },
  { key: 'light', label: 'Light', icon: 'sun.max' },
  { key: 'dark', label: 'Dark', icon: 'moon' },
];

/** Pro: other Home Assistants saved on this phone, to switch to in one tap, and adding one. */
function HomesSetting() {
  const { creds, saved, conn, save, signOut } = useHA();
  const homes = useHomes();
  const { pro } = usePro();
  const [name, setName] = useState<string>();
  useEffect(() => {
    conn?.sendMessagePromise<{ location_name?: string }>({ type: 'get_config' }).then((c) => setName(c.location_name), () => {});
  }, [conn]);
  if (!saved && !homes.length) return null;
  const current = saved && creds ? { name: name || new URL(saved.url).hostname, creds: saved } : null;

  return (
    <Card>
      <ThemedText type="smallBold">Homes</ThemedText>
      <ThemedText type="small" themeColor="textSecondary">
        {current ? `This is ${current.name}.` : 'Sign in to another home above, or go back to one of these.'}
        {pro || homes.length || !SOLD_HERE ? '' : ' With Kestrel Pro, add the cottage or your parents’ place and switch in one tap.'}
      </ThemedText>
      {homes.map((h) => (
        <View key={h.creds.url} style={styles.chips}>
          <Chip icon="house" label={h.name} onPress={() => park(current, h).then(() => save(h.creds))} />
          <Chip
            icon="trash"
            label="Forget"
            onPress={() =>
              Alert.alert(`Forget ${h.name}?`, 'Kestrel signs out of it on this phone.', [
                { text: 'Cancel', style: 'cancel' },
                { text: 'Forget', style: 'destructive', onPress: () => void removeHome(h.creds.url) },
              ])
            }
          />
        </View>
      ))}
      {current && (pro || SOLD_HERE) && (
        <View style={styles.chips}>
          <Chip
            icon="plus"
            label="Add another home"
            onPress={() => (pro ? park(current).then(() => signOut(true)) : showPro('Add more than one home'))}
          />
        </View>
      )}
    </Card>
  );
}

/** Kestrel Pro: what it is and how to get it, or manage it once bought. Only where it's sold. */
function ProSetting() {
  const { pro } = usePro();
  if (!SOLD_HERE) return null;
  return (
    <Card>
      <ThemedText type="smallBold">Kestrel Pro</ThemedText>
      <ThemedText type="small" themeColor="textSecondary">
        {pro
          ? 'Thanks for supporting Kestrel. Guest passes, more homes, more faces, the energy bill, themes and icons are on.'
          : KEYED
            ? 'Guest passes, more than one home, more faces, the energy bill and themes. $9.99 once.'
            : 'Guest passes, more than one home, more faces, the energy bill, themes and app icons. Try it free for 7 days.'}
      </ThemedText>
      <View style={styles.chips}>
        {pro && KEYED ? (
          <Chip icon="key" label="License key" onPress={() => showPro()} />
        ) : pro ? (
          <Chip icon="gearshape" label="Manage subscription" onPress={() => void manage()} />
        ) : (
          <Chip icon="sparkles" label="See Kestrel Pro" onPress={() => showPro()} />
        )}
      </View>
    </Card>
  );
}

const ICONS: [string | null, string][] = [
  [null, 'Espresso'],
  ['AppIcon-Night', 'Night'],
  ['AppIcon-Forest', 'Forest'],
  ['AppIcon-Daylight', 'Daylight'],
  ['AppIcon-Mono', 'Mono'],
];

/** Pro: accent colour, and on iOS the app icon. Without Pro, choosing one opens the paywall. */
function ThemeSetting() {
  const accent = useAccent();
  const { pro } = usePro();
  const [icon, setIcon] = useState<string | null>(null);
  useEffect(() => void store?.icon().then(setIcon, () => {}), []);
  const gate = (go: () => void) => (pro ? go() : showPro('Make Kestrel yours with themes and icons'));
  if (!pro && !SOLD_HERE) return null;
  return (
    <Card>
      <ThemedText type="smallBold">Accent colour</ThemedText>
      <View style={styles.chips}>
        {(Object.keys(ACCENTS) as Accent[]).map((a) => (
          <Chip
            key={a}
            label={a[0].toUpperCase() + a.slice(1)}
            selected={accent === a}
            onPress={() => (a === 'default' ? setAccent(a) : gate(() => setAccent(a)))}
          />
        ))}
      </View>
      {store && (
        <>
          <ThemedText type="smallBold">App icon</ThemedText>
          <View style={styles.chips}>
            {ICONS.map(([name, label]) => (
              <Chip
                key={label}
                label={label}
                selected={icon === name}
                onPress={() =>
                  gate(() => store!.setIcon(name).then(() => setIcon(name), (e: Error) => Alert.alert('Couldn’t change the icon', e.message)))
                }
              />
            ))}
          </View>
        </>
      )}
    </Card>
  );
}

function CameraRefreshSetting() {
  const [seconds, setSeconds] = useCameraRefresh();
  return (
    <Card>
      <ThemedText type="smallBold">Camera pictures on Home</ThemedText>
      <ThemedText type="small" themeColor="textSecondary">
        How often the camera pictures refresh while Home is open. More often uses more data and battery-powered cameras&apos; batteries.
      </ThemedText>
      <View style={styles.chips}>
        {REFRESH_CHOICES.map((s) => (
          <Chip key={s} label={s ? `Every ${s} s` : 'Off'} selected={seconds === s} onPress={() => setSeconds(s)} />
        ))}
      </View>
    </Card>
  );
}

function AppearanceSetting() {
  const look = useLook();
  return (
    <Card>
      <ThemedText type="smallBold">Appearance</ThemedText>
      <View style={styles.chips}>
        {LOOKS.map((l) => (
          <Chip key={l.key} icon={l.icon} label={l.label} selected={look === l.key} onPress={() => setLook(l.key)} />
        ))}
      </View>
    </Card>
  );
}
