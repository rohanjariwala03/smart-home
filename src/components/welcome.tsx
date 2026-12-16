import { useState } from 'react';
import { Image, Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import SettingsScreen from '@/app/settings';
import { Chip } from '@/components/chip';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { setDemo } from '@/demo';
import { useHA } from '@/ha';

/**
 * Covers the tabs until there's something to show: a real Home Assistant or the demo house. Signing out or leaving
 * the demo brings it back. Over the tabs rather than instead of them, so the router (and smarthome://demo) still works.
 */
export function Welcome() {
  const { status } = useHA();
  const [signIn, setSignIn] = useState(false);
  if (status !== 'loading' && status !== 'no-config') return null;

  return (
    <ThemedView style={StyleSheet.absoluteFill}>
      {status === 'loading' ? null : signIn ? (
        <View style={styles.flex}>
          <SettingsScreen />
          <SafeAreaView edges={['top']} style={styles.back}>
            <Pressable accessibilityRole="button" hitSlop={12} onPress={() => setSignIn(false)}>
              <ThemedText type="small" themeColor="textSecondary">‹ Back</ThemedText>
            </Pressable>
          </SafeAreaView>
        </View>
      ) : (
        <SafeAreaView style={[styles.flex, styles.centre]}>
          <Image source={require('@/assets/images/icon.png')} style={styles.icon} />
          <ThemedText type="title">Kestrel</ThemedText>
          <ThemedText themeColor="textSecondary" style={styles.text}>
            Your Home Assistant as a native app: lights, cameras, scenes and alerts, ready without building a dashboard.
          </ThemedText>
          <View style={styles.chips}>
            <Chip icon="person.crop.circle.badge.checkmark" label="Sign in with Home Assistant" selected onPress={() => setSignIn(true)} />
            <Chip icon="sparkles" label="Try the demo house" onPress={() => setDemo(true)} />
          </View>
          <ThemedText type="small" themeColor="textSecondary" style={styles.text}>
            No Home Assistant yet? The demo house shows every screen with made-up devices.
          </ThemedText>
        </SafeAreaView>
      )}
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  centre: { alignItems: 'center', justifyContent: 'center', gap: Spacing.three, padding: Spacing.five },
  icon: { width: 96, height: 96, borderRadius: 22 },
  text: { textAlign: 'center', maxWidth: 420 },
  chips: { gap: Spacing.two, alignItems: 'center', marginVertical: Spacing.three },
  back: { position: 'absolute', top: 0, right: Spacing.four, paddingTop: Spacing.three },
});
