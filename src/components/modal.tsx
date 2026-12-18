import { Modal as RNModal, Platform, StyleSheet, type ModalProps } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useTheme } from '@/hooks/use-theme';

/** React Native's Modal. On Android, which draws edge to edge, the content stays out from under the status and navigation bars. */
export function Modal({ children, ...props }: ModalProps) {
  const theme = useTheme();
  if (Platform.OS !== 'android' || props.transparent) return <RNModal {...props}>{children}</RNModal>;
  return (
    <RNModal {...props}>
      <SafeAreaView edges={['top', 'bottom']} style={[styles.fill, { backgroundColor: theme.background }]}>
        {children}
      </SafeAreaView>
    </RNModal>
  );
}

const styles = StyleSheet.create({ fill: { flex: 1 } });
