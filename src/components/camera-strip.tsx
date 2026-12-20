import { Image } from 'expo-image';
import { useIsFocused } from 'expo-router';
import type { HassEntity } from 'home-assistant-js-websocket';
import { useEffect, useState } from 'react';
import { AppState, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { HaLiveView } from '@/components/ha-live';
import { LiveGrid } from '@/components/live-grid';
import { LiveView } from '@/components/live-view';
import { SymbolView } from '@/components/symbol';
import { Spacing } from '@/constants/theme';
import { useNow } from '@/components/device-extras';
import { camerasOf, name, useHA } from '@/ha';
import { useSaved } from '@/saved';

/** How often camera pictures on Home refresh, in seconds (0: only when Home Assistant sends a new one). Settings › Cameras. */
export const REFRESH_KEY = 'camera-refresh';
export const REFRESH_CHOICES = [5, 10, 30, 0];
export const useCameraRefresh = () => useSaved(REFRESH_KEY, 10);

/** A counter that ticks every `seconds` while this screen is in front and the app is open; 0 never ticks. */
function useTick(seconds: number) {
  const focused = useIsFocused();
  const [tick, setTick] = useState(0);
  const [awake, setAwake] = useState(AppState.currentState === 'active');
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => setAwake(s === 'active'));
    return () => sub.remove();
  }, []);
  useEffect(() => {
    if (!seconds || !focused || !awake) return;
    const t = setInterval(() => setTick((n) => n + 1), seconds * 1000);
    return () => clearInterval(t);
  }, [seconds, focused, awake]);
  return tick;
}

const fresh = (url: string, tick: number) => (tick ? `${url}${url.includes('?') ? '&' : '?'}_=${tick}` : url);

const ago = (iso: string, now: number) => {
  const min = Math.round((now - +new Date(iso)) / 60e3);
  return min < 1 ? 'just now' : min < 60 ? `${min} min ago` : `${Math.round(min / 60)} h ago`;
};

// Dashboard row of camera snapshots (all of them, or just `ids`). Tap one for live view; "All live" opens the grid of
// Local Camera Vision's cameras. Other cameras play through Home Assistant's own stream.
export function CameraStrip({ ids }: { ids?: string[] }) {
  const { creds, entities, devices: registry } = useHA();
  const [watch, setWatch] = useState<HassEntity>();
  const [grid, setGrid] = useState(false);
  const [refresh] = useCameraRefresh();
  const tick = useTick(refresh);
  const now = useNow(60e3);
  const cameras = camerasOf(entities, registry).filter((e) => !ids || ids.includes(e.entity_id));
  const gridded = cameras.filter((e) => e.attributes.snapshot_of);
  if (!creds || !cameras.length) return null;

  const live = (slug: string) =>
    Object.values(entities).find((e) => e.entity_id.startsWith('camera.') && e.attributes.proxy_slug === slug);

  return (
    <>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
        {cameras.map((e) => {
          const slug = e.entity_id.split('.')[1];
          const motion = entities[`binary_sensor.${slug}_motion`]?.state === 'on';
          // What the camera last saw (Blink Vision / Local Camera Vision), if it was in the last day.
          const seen = entities[`sensor.${slug}_last_detection`];
          const at: string | undefined = seen?.attributes.created_at;
          const badge = at && seen?.state && now - +new Date(at) < 86400e3 ? `${seen.state} · ${ago(at, now)}` : undefined;
          return (
            <Pressable
              key={e.entity_id}
              accessibilityRole="button"
              accessibilityLabel={`${name(e)} live view`}
              onPress={() => setWatch(e)}
              style={({ pressed }) => [styles.card, pressed && styles.pressed]}>
              {e.attributes.entity_picture && (
                // A new address each tick fetches a fresh picture; the old one stays up until it arrives, then fades.
                <Image
                  source={{ uri: fresh(`${creds.url}${e.attributes.entity_picture}`, tick) }}
                  style={StyleSheet.absoluteFill}
                  contentFit="cover"
                  transition={300}
                  cachePolicy="none"
                />
              )}
              <View style={styles.shade} />
              {badge && (
                <View style={styles.badge}>
                  <Text style={styles.badgeText} numberOfLines={1}>{badge}</Text>
                </View>
              )}
              <View style={styles.label}>
                {motion && <View style={styles.dot} />}
                <Text style={styles.name} numberOfLines={1}>
                  {name(e)}
                </Text>
                <SymbolView name="play.circle.fill" size={18} tintColor="#fff" />
              </View>
            </Pressable>
          );
        })}
        {gridded.length > 1 && (
          <Pressable
            accessibilityRole="button"
            onPress={() => setGrid(true)}
            style={({ pressed }) => [styles.card, styles.all, pressed && styles.pressed]}>
            <SymbolView name="square.grid.2x2.fill" size={26} tintColor="#fff" />
            <Text style={styles.name}>All live</Text>
          </Pressable>
        )}
      </ScrollView>

      {watch && !watch.attributes.snapshot_of && <HaLiveView camera={watch} onClose={() => setWatch(undefined)} />}
      {watch?.attributes.snapshot_of && (
        <LiveView
          creds={creds}
          slug={watch.attributes.snapshot_of}
          title={name(watch)}
          ptt={live(watch.attributes.snapshot_of)?.attributes.ptt_supported !== false}
          onClose={() => setWatch(undefined)}
        />
      )}
      {grid && (
        <LiveGrid
          creds={creds}
          cameras={gridded.map((e) => ({ slug: e.attributes.snapshot_of, name: name(e) }))}
          onClose={() => setGrid(false)}
        />
      )}
    </>
  );
}

const styles = StyleSheet.create({
  row: { gap: Spacing.two },
  card: { width: 200, height: 112, borderRadius: 16, overflow: 'hidden', backgroundColor: '#1c1c1e' },
  all: { width: 112, alignItems: 'center', justifyContent: 'center', gap: Spacing.two },
  shade: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(0,0,0,0.25)' },
  label: {
    position: 'absolute',
    left: Spacing.two,
    right: Spacing.two,
    bottom: Spacing.two,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  badge: { position: 'absolute', top: Spacing.two, left: Spacing.two, right: Spacing.two, alignSelf: 'flex-start' },
  badgeText: {
    alignSelf: 'flex-start',
    overflow: 'hidden',
    color: '#fff',
    fontSize: 12,
    fontWeight: '700',
    backgroundColor: 'rgba(0,0,0,0.55)',
    borderRadius: 8,
    paddingHorizontal: 7,
    paddingVertical: 3,
  },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#FF3B30' },
  name: { flex: 1, color: '#fff', fontWeight: '700', fontSize: 14 },
  pressed: { opacity: 0.7 },
});
