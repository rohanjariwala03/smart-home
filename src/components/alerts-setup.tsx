import { useState } from 'react';
import { Linking, Platform, StyleSheet, View } from 'react-native';

import { AddDeviceSheet } from '@/components/add-device';
import { Chip } from '@/components/chip';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useHA } from '@/ha';

const HACS = '/_my_redirect/hacs_repository?owner=rohanjariwala03&repository=ha-kestrel-push&category=integration';

/** Shown where alerts can't be turned on yet: Home Assistant has no way to reach this phone. */
export function AlertsSetup() {
  const { creds, conn } = useHA();
  const [setup, setSetup] = useState(false);
  // Kestrel push goes through Apple, so on Android the Home Assistant app is the way.
  if (Platform.OS !== 'ios')
    return (
      <ThemedText type="small" themeColor="textSecondary">
        Alerts need a way to reach this phone: install the Home Assistant app on it and sign in.
      </ThemedText>
    );
  return (
    <>
      <ThemedText type="small" themeColor="textSecondary">
        Alerts need a way to reach this phone. Add Kestrel push, free, to Home Assistant:{'\n'}1. Download it in HACS, then
        restart Home Assistant.{'\n'}2. Set it up here.{'\n'}Or install the Home Assistant app on this phone and sign in.
      </ThemedText>
      {creds && (
        <View style={styles.wrap}>
          <Chip icon="1.circle" label="Open in HACS" onPress={() => Linking.openURL(creds.url + HACS)} />
          <Chip icon="2.circle" label="Set up Kestrel push" disabled={!conn} onPress={() => setSetup(true)} />
        </View>
      )}
      {setup && <AddDeviceSheet start={{ handler: 'smarthome_push' }} onClose={() => setSetup(false)} />}
    </>
  );
}

const styles = StyleSheet.create({ wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two } });
