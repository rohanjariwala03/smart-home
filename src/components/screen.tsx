import { useEffect, useState, type ReactNode, type Ref } from 'react';
import { Linking, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Chip } from '@/components/chip';
import { SymbolView } from '@/components/symbol';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { BottomTabInset, DEVICE, Spacing } from '@/constants/theme';
import { useHA, type Status } from '@/ha';
import { useTheme } from '@/hooks/use-theme';
import { localNetworkDenied } from '../../modules/ha-discovery';

const BANNER: Partial<Record<Status, string>> = {
  'no-config': 'Not set up yet: connect to your Home Assistant under Settings.',
  connecting: 'Connecting to Home Assistant…',
  disconnected: 'Disconnected. Reconnecting; states below may be stale.',
  error: 'Connection failed. Check Settings.',
};

/** `readable` keeps lists of text (Status, Settings) to a comfortable width on an iPad, centred. */
export function Screen({ title, subtitle, action, readable, scrollRef, backdrop, children }: {
  title: string;
  subtitle?: string;
  action?: ReactNode;
  readable?: boolean;
  scrollRef?: Ref<ScrollView>;
  /** Drawn behind the top of the screen (Home's sky). */
  backdrop?: ReactNode;
  children: ReactNode;
}) {
  const { status, error } = useHA();
  const offline = useOffline(status, error);
  const banner = offline ? undefined : BANNER[status];

  return (
    <ThemedView style={styles.flex}>
      {backdrop}
      <SafeAreaView style={styles.flex} edges={['top']}>
        <ScrollView ref={scrollRef} contentContainerStyle={[styles.content, readable && styles.readable, Platform.OS === 'web' && styles.belowTabs]}>
          <View style={styles.header}>
            <View style={styles.flex}>
              <ThemedText style={styles.title} maxFontSizeMultiplier={1.3}>
                {title}
              </ThemedText>
              {subtitle && (
                // Over the sky the grey is too faint: the main text colour, softened.
                <ThemedText type="small" themeColor={backdrop ? 'text' : 'textSecondary'} style={backdrop ? styles.onSky : undefined}>
                  {subtitle}
                </ThemedText>
              )}
            </View>
            {action}
          </View>
          {offline && <HubOffline />}
          {banner && (
            <ThemedView type="backgroundSelected" style={styles.banner}>
              <ThemedText type="small">{banner}</ThemedText>
            </ThemedView>
          )}
          {children}
        </ScrollView>
      </SafeAreaView>
    </ThemedView>
  );
}

/** Hub unreachable (not a wrong token), or disconnected for over 10 s: brief network blips don't count. */
function useOffline(status: Status, error?: string) {
  const [long, setLong] = useState(false);
  useEffect(() => {
    if (status !== 'disconnected') return;
    const t = setTimeout(() => setLong(true), 10_000);
    return () => {
      clearTimeout(t);
      setLong(false);
    };
  }, [status]);
  return (status === 'error' && error !== 'Invalid token') || long;
}

/** Why it's offline, when the app can tell: iOS blocking the home network, or an address missing HA's port. */
function HubOffline() {
  const { saved } = useHA();
  const [denied, setDenied] = useState(false);
  useEffect(() => {
    if (saved?.url) localNetworkDenied(saved.url).then(setDenied, () => {});
  }, [saved?.url]);
  const noPort = !!saved?.url && /^http:\/\/[^/:]+\/?$/.test(saved.url); // http://homeassistant.local: HA usually listens on 8123 (some installs use 80)

  if (denied)
    return (
      <ThemedView type="backgroundElement" style={styles.card}>
        <View style={styles.header}>
          <SymbolView name="wifi.exclamationmark" size={20} tintColor="#FF9F0A" />
          <ThemedText type="smallBold" style={styles.flex}>Kestrel can’t use your home network</ThemedText>
        </View>
        <ThemedText type="small" themeColor="textSecondary">
          iOS is blocking Kestrel from your Wi-Fi, so it can’t reach Home Assistant at home. Turn on Local Network for
          Kestrel in Settings, then come back.
        </ThemedText>
        <View style={styles.chips}>
          <Chip icon="gearshape.fill" label="Open Settings" onPress={() => void Linking.openSettings()} />
        </View>
      </ThemedView>
    );

  return (
    <ThemedView type="backgroundElement" style={styles.card}>
      <View style={styles.header}>
        <SymbolView name="wifi.exclamationmark" size={20} tintColor="#FF9F0A" />
        <ThemedText type="smallBold" style={styles.flex}>Hub offline</ThemedText>
      </View>
      {noPort && (
        <ThemedText type="small">
          The address has no port. If Home Assistant uses its usual port, add :8123 at the end, e.g.{' '}
          {saved?.url.replace(/\/$/, '')}:8123 (Settings › Home Assistant).
        </ThemedText>
      )}
      <ThemedText type="small" themeColor="textSecondary">
        Home Assistant isn’t answering: it may be off, restarting or asleep, or this {DEVICE} is away from home without an
        away address (Settings › Home Assistant). What you see may be out of date, and alerts and schedules wait until
        it’s back. Reconnecting by itself.
      </ThemedText>
    </ThemedView>
  );
}

export function Card({ children, dim }: { children: ReactNode; dim?: boolean }) {
  const theme = useTheme();
  return (
    <ThemedView type="backgroundElement" style={[styles.card, { borderColor: theme.backgroundSelected, boxShadow: theme.shadow }, dim && styles.dim]}>
      {children}
    </ThemedView>
  );
}

/** A row that opens to show settings you don't need every day. `summary` shows what's on while closed. */
export function Disclosure({ title, summary, initiallyOpen, children }: {
  title: string;
  summary?: string;
  initiallyOpen?: boolean;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(!!initiallyOpen);
  const theme = useTheme();
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        hitSlop={6}
        onPress={() => setOpen(!open)}
        style={({ pressed }) => [styles.header, styles.disclosure, pressed && styles.pressed]}>
        <ThemedText style={styles.flex}>{title}</ThemedText>
        {summary && !open && (
          <ThemedText type="small" themeColor="textSecondary" numberOfLines={1} style={styles.summary}>
            {summary}
          </ThemedText>
        )}
        <SymbolView name={open ? 'chevron.up' : 'chevron.down'} size={14} tintColor={theme.textSecondary} />
      </Pressable>
      {open && children}
    </>
  );
}

const styles = StyleSheet.create({
  onSky: { opacity: 0.8 },
  flex: { flex: 1 },
  title: { fontSize: 34, lineHeight: 41, fontWeight: '700', letterSpacing: 0.4 },
  disclosure: { paddingVertical: Spacing.one },
  summary: { flexShrink: 1 },
  pressed: { opacity: 0.6 },
  header: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  content: { padding: Spacing.three, gap: Spacing.four, paddingBottom: BottomTabInset + Spacing.three },
  belowTabs: { paddingTop: 64 }, // Mac app: the tab bar sits on top of the page, beside the window's traffic lights
  readable: { width: '100%', maxWidth: 720, alignSelf: 'center' },
  banner: { padding: Spacing.three, borderRadius: 12 },
  // A hairline edge lifts cards off the background, in light and dark.
  card: { padding: Spacing.three, borderRadius: 14, gap: Spacing.two, borderWidth: StyleSheet.hairlineWidth },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  dim: { opacity: 0.45 },
});
