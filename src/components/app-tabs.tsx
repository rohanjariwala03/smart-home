import { NativeTabs } from 'expo-router/unstable-native-tabs';
import { Platform, useColorScheme } from 'react-native';

import { ACCENTS, useAccent } from '@/appearance';
import { Colors } from '@/constants/theme';

export default function AppTabs() {
  const scheme = useColorScheme();
  const colors = Colors[scheme === 'unspecified' ? 'light' : scheme];
  const accent = ACCENTS[useAccent()] || undefined;

  return (
    <NativeTabs
      tintColor={accent}
      backgroundColor={colors.background}
      indicatorColor={colors.backgroundElement}
      labelStyle={{ selected: { color: colors.text } }}
      // Android's default selected icon is the indicator's colour, so it vanished; iOS keeps its system tint.
      iconColor={Platform.OS === 'android' ? { default: colors.textSecondary, selected: colors.text } : undefined}
      labelVisibilityMode="labeled"
      // UIKit can't see RN ScrollViews, so it thinks we're always at the scroll edge and drops the bar background.
      disableTransparentOnScrollEdge>
      <NativeTabs.Trigger name="index">
        <NativeTabs.Trigger.Label>Home</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf="house.fill" md="home" />
      </NativeTabs.Trigger>

      <NativeTabs.Trigger name="devices">
        <NativeTabs.Trigger.Label>Devices</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf="lightbulb.2.fill" md="lightbulb" />
      </NativeTabs.Trigger>

      <NativeTabs.Trigger name="cameras">
        <NativeTabs.Trigger.Label>Cameras</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf="video.fill" md="videocam" />
      </NativeTabs.Trigger>

      <NativeTabs.Trigger name="status">
        <NativeTabs.Trigger.Label>Status</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf="heart.text.square.fill" md="monitor_heart" />
      </NativeTabs.Trigger>

      <NativeTabs.Trigger name="settings">
        <NativeTabs.Trigger.Label>Settings</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf="gearshape.fill" md="settings" />
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
