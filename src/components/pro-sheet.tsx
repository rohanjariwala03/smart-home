import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Keyboard, Linking, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';

import { Modal } from '@/components/modal';
import { SymbolView, type SFSymbol } from '@/components/symbol';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { DEVICE, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { activate, buy, forgetKey, GUMROAD, hidePro, KEYED, restore, usePro } from '@/pro';

const GOLD = '#E8B44A'; // the app icon's house

// Keep this to what has shipped: App Review checks that each line is in the app.
const FEATURES: [SFSymbol, string, string][] = [
  ['person.badge.key', 'Guest passes', 'Send a cleaner, dog walker or guest a link that opens only the devices you pick, until it expires.'],
  ['house.and.flag', 'More than one home', 'The cottage, your parents’ place: switch homes in one tap.'],
  ['dollarsign.circle', 'Energy bill', 'What this month costs so far, and which devices use the most.'],
  ['paintpalette', 'Themes and icons', 'Accent colours, and app icons on iPhone, to match your home.'],
];

const TERMS = 'https://www.apple.com/legal/internet-services/itunes/dev/stdeula/';
const PRIVACY = 'https://rohanjariwala.web.app/kestrel/privacy/';

/** The Kestrel Pro paywall, opened with showPro(why). */
export function ProSheet() {
  const { why, plans, pro, hasKey } = usePro();
  const theme = useTheme();
  const [chosen, setChosen] = useState(0);
  const [busy, setBusy] = useState(false);
  // Android's keyboard covers the sheet (it doesn't resize): make room under the key field and scroll to it.
  const scroll = useRef<ScrollView>(null);
  const [keyboard, setKeyboard] = useState(0);
  useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', (e) => setKeyboard(e.endCoordinates.height));
    const hide = Keyboard.addListener('keyboardDidHide', () => setKeyboard(0));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  if (why === undefined) return null;
  const plan = plans[chosen];

  const run = async (task: () => Promise<boolean>, none?: string) => {
    setBusy(true);
    try {
      if (await task()) hidePro();
      else if (none) Alert.alert(none);
    } catch (e) {
      Alert.alert('Couldn’t reach the App Store', e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal visible animationType="slide" presentationStyle="pageSheet" onRequestClose={hidePro}>
      <ThemedView style={styles.flex}>
        <View style={styles.header}>
          <View style={styles.flex} />
          <Pressable accessibilityRole="button" onPress={hidePro} hitSlop={12}>
            <ThemedText type="linkPrimary">{pro ? 'Done' : 'Not now'}</ThemedText>
          </Pressable>
        </View>
        <ScrollView
          ref={scroll}
          contentContainerStyle={[styles.body, !!keyboard && { paddingBottom: keyboard }]}
          keyboardShouldPersistTaps="handled"
          onContentSizeChange={() => keyboard && scroll.current?.scrollToEnd()}>
          <SymbolView name="sparkles" size={40} tintColor={GOLD} />
          <ThemedText type="subtitle">{pro ? 'You have Kestrel Pro' : 'Kestrel Pro'}</ThemedText>
          {!!why && !pro && <ThemedText themeColor="textSecondary">{why}</ThemedText>}
          {FEATURES.map(([icon, title, text]) => (
            <View key={title} style={styles.feature}>
              <SymbolView name={icon} size={22} tintColor={GOLD} />
              <View style={styles.flex}>
                <ThemedText type="smallBold">{title}</ThemedText>
                <ThemedText type="small" themeColor="textSecondary">
                  {text}
                </ThemedText>
              </View>
            </View>
          ))}
          {KEYED && <KeyPanel pro={pro} hasKey={!!hasKey} />}
          {!pro && !KEYED && (
            <>
              {!plans.length && <ActivityIndicator style={styles.loading} />}
              {plans.map((p, i) => (
                <Pressable
                  key={p.id}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: i === chosen }}
                  onPress={() => setChosen(i)}
                  style={[styles.plan, { borderColor: i === chosen ? GOLD : theme.backgroundSelected, backgroundColor: theme.backgroundElement }]}>
                  <View style={styles.flex}>
                    <ThemedText type="smallBold">{p.period === 'year' ? 'Yearly' : 'Monthly'}</ThemedText>
                    <ThemedText type="small" themeColor="textSecondary">
                      {p.price} a {p.period}
                      {p.trial ? ', after a 7-day free trial' : ''}
                    </ThemedText>
                  </View>
                  {p.period === 'year' && <ThemedText type="small" style={styles.save}>Best value</ThemedText>}
                </Pressable>
              ))}
              <Pressable
                accessibilityRole="button"
                disabled={!plan || busy}
                onPress={() => plan && run(() => buy(plan.id))}
                style={[styles.buy, (!plan || busy) && styles.dim]}>
                {busy ? <ActivityIndicator color="#2A1A11" /> : <ThemedText style={styles.buyText}>{plan?.trial ? 'Start free trial' : 'Subscribe'}</ThemedText>}
              </Pressable>
              <ThemedText type="small" themeColor="textSecondary" style={styles.fine}>
                {plan
                  ? `${plan.trial ? 'Free for 7 days, then ' : ''}${plan.price} a ${plan.period}. Renews automatically until you cancel, at least 24 hours before the end of the period, in Settings › Apple ID › Subscriptions.`
                  : ' '}
              </ThemedText>
              <View style={styles.links}>
                <Pressable onPress={() => run(restore, 'No Kestrel Pro subscription was found for this Apple ID.')}>
                  <ThemedText type="small" themeColor="textSecondary">Restore purchases</ThemedText>
                </Pressable>
                <Pressable onPress={() => Linking.openURL(TERMS)}>
                  <ThemedText type="small" themeColor="textSecondary">Terms</ThemedText>
                </Pressable>
                <Pressable onPress={() => Linking.openURL(PRIVACY)}>
                  <ThemedText type="small" themeColor="textSecondary">Privacy</ThemedText>
                </Pressable>
              </View>
            </>
          )}
        </ScrollView>
      </ThemedView>
    </Modal>
  );
}

/** The website's desktop app and the Android APK: buy a license key on Gumroad, then paste it here. */
function KeyPanel({ pro, hasKey }: { pro: boolean; hasKey: boolean }) {
  const theme = useTheme();
  const [key, setKey] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  if (pro)
    return hasKey ? (
      <Pressable onPress={() => void forgetKey()}>
        <ThemedText type="small" themeColor="textSecondary" style={styles.fine}>
          Moving to another {DEVICE}? Remove the license key from this one
        </ThemedText>
      </Pressable>
    ) : (
      <ThemedText type="small" themeColor="textSecondary" style={styles.fine}>
        You used Kestrel before Pro came to Android, so it’s on for you. Thanks!
      </ThemedText>
    );

  const go = async () => {
    setBusy(true);
    setProblem('');
    try {
      if (await activate(key)) hidePro();
      else setProblem('Gumroad doesn’t know that key. It’s in your Gumroad receipt email.');
    } catch {
      setProblem('Couldn’t reach Gumroad. Check the internet connection and try again.');
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <Pressable accessibilityRole="link" onPress={() => Linking.openURL(GUMROAD)} style={styles.buy}>
        <ThemedText style={styles.buyText}>Buy Kestrel Pro, $9.99</ThemedText>
      </Pressable>
      <ThemedText type="small" themeColor="textSecondary" style={styles.fine}>
        Pay once, no subscription. Gumroad emails you a license key: paste it here, and in Home Assistant › Kestrel push › Configure for guest passes.
      </ThemedText>
      <TextInput
        style={[styles.input, { color: theme.text, borderColor: theme.textSecondary }]}
        value={key}
        onChangeText={setKey}
        onSubmitEditing={() => key.trim() && void go()}
        placeholder="License key"
        placeholderTextColor={theme.textSecondary}
        autoCapitalize="characters"
        autoCorrect={false}
      />
      <Pressable
        accessibilityRole="button"
        disabled={!key.trim() || busy}
        onPress={() => void go()}
        style={[styles.plan, styles.center, { borderColor: GOLD }, (!key.trim() || busy) && styles.dim]}>
        {busy ? <ActivityIndicator /> : <ThemedText type="smallBold">Turn on Pro</ThemedText>}
      </Pressable>
      {!!problem && (
        <ThemedText type="small" style={styles.fine}>
          {problem}
        </ThemedText>
      )}
      <Pressable onPress={() => Linking.openURL(PRIVACY)}>
        <ThemedText type="small" themeColor="textSecondary" style={styles.fine}>
          Privacy
        </ThemedText>
      </Pressable>
    </>
  );
}

const styles = StyleSheet.create({
  input: { borderWidth: 1, borderRadius: 10, padding: Spacing.two, fontSize: 16 },
  center: { justifyContent: 'center' },
  flex: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', padding: Spacing.three },
  body: { paddingHorizontal: Spacing.four, paddingBottom: Spacing.six, gap: Spacing.three, alignItems: 'stretch' },
  feature: { flexDirection: 'row', gap: Spacing.three, alignItems: 'flex-start' },
  loading: { marginVertical: Spacing.three },
  plan: { flexDirection: 'row', alignItems: 'center', padding: Spacing.three, borderRadius: 14, borderWidth: 2 },
  save: { color: GOLD, fontWeight: '600' },
  buy: { backgroundColor: GOLD, borderRadius: 14, paddingVertical: Spacing.three, alignItems: 'center' },
  buyText: { color: '#2A1A11', fontWeight: '700', fontSize: 17 },
  dim: { opacity: 0.5 },
  fine: { textAlign: 'center' },
  links: { flexDirection: 'row', justifyContent: 'center', gap: Spacing.four },
});
