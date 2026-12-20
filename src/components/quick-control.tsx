import * as Haptics from 'expo-haptics';
import type { HassEntity } from 'home-assistant-js-websocket';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';

import { Chip } from '@/components/chip';
import { Modal } from '@/components/modal';
import { name, useHA } from '@/ha';

const HEIGHT = 340;

/**
 * What a press and hold on a tile adjusts, Apple Home style: a light's brightness, a cover's position or a fan's
 * speed, as 0–100. Undefined for anything else (it keeps its menu).
 */
export function slideOf(entity: HassEntity): { value: number; word: string; set: (v: number) => [string, string, object] } | undefined {
  const [domain] = entity.entity_id.split('.');
  const a = entity.attributes;
  const f: number = a.supported_features ?? 0;
  const id = { entity_id: entity.entity_id };
  if (domain === 'light' && (a.supported_color_modes ?? []).some((m: string) => m !== 'onoff'))
    return {
      value: entity.state === 'on' ? Math.round((a.brightness ?? 255) / 2.55) : 0,
      word: 'Brightness',
      set: (v) => (v ? ['light', 'turn_on', { ...id, brightness_pct: v }] : ['light', 'turn_off', id]),
    };
  if (domain === 'cover' && f & 4)
    return { value: a.current_position ?? 0, word: 'Open', set: (v) => ['cover', 'set_cover_position', { ...id, position: v }] };
  if (domain === 'fan' && f & 1)
    return {
      value: entity.state === 'on' ? (a.percentage ?? 0) : 0,
      word: 'Speed',
      set: (v) => (v ? ['fan', 'set_percentage', { ...id, percentage: v }] : ['fan', 'turn_off', id]),
    };
}

/** A big slider over the screen: drag up or down, let go to send it. "More" opens the tile's usual menu. */
export function QuickControl({ entity, color, onClose, onMore }: { entity: HassEntity; color: string; onClose: () => void; onMore: () => void }) {
  const { call } = useHA();
  const slide = slideOf(entity)!;
  const [value, setValue] = useState(slide.value);
  const [from, setFrom] = useState(slide.value);

  const clamp = (v: number) => Math.max(0, Math.min(100, Math.round(v)));
  const pan = Gesture.Pan()
    .runOnJS(true)
    .minDistance(0)
    .onBegin(() => setFrom(value))
    .onUpdate((e) => {
      const next = clamp(from - (e.translationY / HEIGHT) * 100);
      if ((next === 0 || next === 100) && next !== value) Haptics.selectionAsync();
      setValue(next);
    })
    .onEnd(() => {
      const [domain, service, data] = slide.set(value);
      call(domain, service, data);
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    });

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        {/* Tapping around the slider closes it; the slider itself is drawn above, so drags never close it. */}
        <Pressable accessibilityRole="button" accessibilityLabel="Close" style={StyleSheet.absoluteFill} onPress={onClose} />
        <Text style={styles.name} numberOfLines={1}>{name(entity)}</Text>
        <Text style={styles.value} accessibilityLiveRegion="polite">{value ? `${value}%` : 'Off'}</Text>
        <GestureHandlerRootView style={styles.root}>
          <GestureDetector gesture={pan}>
            <View
              style={styles.pill}
              accessible
              accessibilityRole="adjustable"
              accessibilityLabel={`${name(entity)} ${slide.word.toLowerCase()}`}
              accessibilityValue={{ min: 0, max: 100, now: value }}
              accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
              onAccessibilityAction={(e) => {
                const next = clamp(value + (e.nativeEvent.actionName === 'increment' ? 10 : -10));
                setValue(next);
                const [domain, service, data] = slide.set(next);
                call(domain, service, data);
              }}>
              <View style={[styles.fill, { height: `${value}%`, backgroundColor: color }]} />
            </View>
          </GestureDetector>
        </GestureHandlerRootView>
        <Text style={styles.word}>{slide.word}</Text>
        <Chip icon="ellipsis.circle" label="More" onPress={onMore} />
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.72)', alignItems: 'center', justifyContent: 'center', gap: 14, padding: 32 },
  name: { color: '#FFFFFF', fontSize: 20, fontWeight: '700' },
  value: { color: 'rgba(255,255,255,0.75)', fontSize: 17, fontWeight: '600', fontVariant: ['tabular-nums'] },
  root: { flexGrow: 0 }, // its default flex: 1 would stretch over the screen and push the rest to the edges
  pill: { width: 120, height: HEIGHT, borderRadius: 36, borderCurve: 'continuous', overflow: 'hidden', backgroundColor: 'rgba(255,255,255,0.16)', justifyContent: 'flex-end' },
  fill: { width: '100%' },
  word: { color: 'rgba(255,255,255,0.6)', fontSize: 13, fontWeight: '600' },
});
