import { useEffect, useState } from 'react';
import { ActionSheetIOS, Modal, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

type Sheet = { title: string; options: string[]; onPick: (i: number) => void };
let show: ((s: Sheet | undefined) => void) | undefined;

/** ActionSheetIOS on iPhone; on Android a bottom list drawn by <ActionSheetHost /> (mounted once in the root layout). */
export function showActionSheet(title: string, options: string[], onPick: (i: number) => void, anchor?: number) {
  if (Platform.OS === 'ios')
    ActionSheetIOS.showActionSheetWithOptions({ title, options: [...options, 'Cancel'], cancelButtonIndex: options.length, anchor }, (i) => i < options.length && onPick(i));
  else show?.({ title, options, onPick });
}

export function ActionSheetHost() {
  const theme = useTheme();
  const [sheet, setSheet] = useState<Sheet>();
  useEffect(() => {
    show = setSheet;
    return () => void (show = undefined);
  }, []);
  const close = () => setSheet(undefined);
  return (
    <Modal visible={!!sheet} transparent animationType="fade" onRequestClose={close}>
      <Pressable style={styles.scrim} onPress={close}>
        <View style={[styles.card, { backgroundColor: theme.backgroundElement }]}>
          <ThemedText type="smallBold" themeColor="textSecondary" style={styles.title}>
            {sheet?.title}
          </ThemedText>
          <ScrollView>
            {sheet?.options.map((o, i) => (
              <Pressable
                key={o + i}
                accessibilityRole="button"
                style={styles.option}
                onPress={() => {
                  close();
                  sheet.onPick(i);
                }}>
                <ThemedText>{o}</ThemedText>
              </Pressable>
            ))}
          </ScrollView>
        </View>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  scrim: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.4)' },
  card: { maxHeight: '70%', borderTopLeftRadius: 20, borderTopRightRadius: 20, paddingBottom: Spacing.five },
  title: { padding: Spacing.three },
  option: { paddingHorizontal: Spacing.three, paddingVertical: 14 },
});
