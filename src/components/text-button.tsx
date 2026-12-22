import { Pressable, StyleSheet } from 'react-native';

import { ThemedText } from '@/components/themed-text';

type Props = { title: string; onPress: () => void; disabled?: boolean; color?: string };

/**
 * A text button styled like the app's other text actions ("Done"), the same on every platform. React Native's own
 * Button is a blue uppercase bar on Android and the Mac app.
 */
export function Button({ title, onPress, disabled, color }: Props) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      hitSlop={8}
      style={({ pressed }) => [styles.button, pressed && styles.pressed, disabled && styles.disabled]}>
      <ThemedText type="linkPrimary" style={[styles.text, !!color && { color }]}>
        {title}
      </ThemedText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: { paddingVertical: 4, paddingHorizontal: 4, alignItems: 'center' },
  pressed: { opacity: 0.4 },
  disabled: { opacity: 0.35 },
  text: { fontSize: 16 },
});
