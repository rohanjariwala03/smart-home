import { useState } from 'react';
import { ActivityIndicator, Alert, Linking, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { Modal } from '@/components/modal';
import { SymbolView, type SFSymbol } from '@/components/symbol';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { buy, FREE_FACES, hidePro, restore, usePro } from '@/pro';

const GOLD = '#E8B44A'; // the app icon's house

// Keep this to what has shipped: App Review checks that each line is in the app.
const FEATURES: [SFSymbol, string, string][] = [
  ['person.badge.key', 'Guest passes', 'Send a cleaner, dog walker or guest a link that opens only the devices you pick, until it expires.'],
  ['house.and.flag', 'More than one home', 'The cottage, your parents’ place: switch homes in one tap.'],
  ['person.crop.square.badge.camera', 'More faces', `Teach the cameras more than ${FREE_FACES} people.`],
  ['dollarsign.circle', 'Energy bill', 'What this month costs so far, and which devices use the most.'],
  ['paintpalette', 'Themes and icons', 'Accent colours and app icons to match your home.'],
];

const TERMS = 'https://www.apple.com/legal/internet-services/itunes/dev/stdeula/';
const PRIVACY = 'https://rohanjariwala.web.app/kestrel/privacy/';

/** The Kestrel Pro paywall, opened with showPro(why). */
export function ProSheet() {
  const { why, plans, pro } = usePro();
  const theme = useTheme();
  const [chosen, setChosen] = useState(0);
  const [busy, setBusy] = useState(false);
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
        <ScrollView contentContainerStyle={styles.body}>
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
          {!pro && (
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

const styles = StyleSheet.create({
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
