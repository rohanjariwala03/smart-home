import type { HassEntity } from 'home-assistant-js-websocket';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';

import { SymbolView, type SFSymbol } from '@/components/symbol';
import { degrees } from '@/climate';
import { active, GAP, Tile, tileWidth } from '@/components/device-tile';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { FavouriteStar, useFavourites } from '@/favourites';
import { useTheme } from '@/hooks/use-theme';
import { useSaved } from '@/saved';

/** A pinned room is kept in the favourites list as `room:<area name>`; the widget and watch skip ids they don't know. */
export const roomId = (room: string) => `room:${room}`;
export const roomOf = (id: string) => (id.startsWith('room:') ? id.slice(5) : undefined);

// A room's icon from its name; a plain grid for anything else.
const ROOM_ICONS: [RegExp, SFSymbol][] = [
  [/bed|nursery|guest/i, 'bed.double.fill'],
  [/living|lounge|family|den/i, 'sofa.fill'],
  [/kitchen|dining/i, 'fork.knife'],
  [/garage|driveway/i, 'car.fill'],
  [/bath|shower|toilet|wc|powder/i, 'shower.fill'],
  [/office|study|desk/i, 'desktopcomputer'],
  [/garden|yard|patio|deck|porch|balcony|outside|outdoor/i, 'tree.fill'],
  [/door|entr|hall|foyer|mudroom/i, 'door.left.hand.open'],
  [/laundry|utility/i, 'washer.fill'],
  [/kid|child|play/i, 'figure.child'],
  [/stair|basement|attic/i, 'stairs'],
];
const roomIcon = (room: string): SFSymbol => ROOM_ICONS.find(([re]) => re.test(room))?.[1] ?? 'square.split.2x2.fill';

/**
 * One room as a card: its icon, name and a summary (how many are on, someone there, the temperature), ☆ to pin it to
 * Home, and its device tiles. Tap the header to fold the room away; folded rooms are remembered on this device.
 */
export function RoomSection({ room, title = room, devices, reading, pinnable, onSettings, onLayout }: {
  room: string;
  title?: string;
  devices: HassEntity[];
  reading?: { temperature?: number; occupied?: boolean };
  pinnable?: boolean;
  onSettings: (entityId: string) => void;
  onLayout?: (y: number) => void;
}) {
  const { width, fontScale } = useWindowDimensions();
  const { isFavourite, toggle } = useFavourites();
  const pinned = isFavourite(roomId(room));
  const theme = useTheme();
  const [folded, setFolded] = useSaved<string[]>('folded-rooms', []);
  const open = !folded.includes(room);
  const on = devices.filter(active).length;
  // A room with a light on glows warm, so lit rooms stand out as you scroll.
  const lit = devices.some((e) => e.entity_id.startsWith('light.') && e.state === 'on');
  const summary = [
    on ? `${on} on` : 'All off',
    reading?.temperature !== undefined ? degrees(reading.temperature) : '',
  ].filter(Boolean).join(' · ');
  return (
    <View style={styles.section} onLayout={onLayout && ((e) => onLayout(e.nativeEvent.layout.y))}>
      <View style={[styles.header, { backgroundColor: theme.backgroundElement, boxShadow: theme.shadow }, lit && styles.lit]}>
        {lit && <View pointerEvents="none" style={styles.glow} />}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${title}, ${summary}${reading?.occupied ? ', someone is there' : ''}`}
          accessibilityState={{ expanded: open }}
          accessibilityHint={open ? 'Folds the room away' : 'Shows its devices'}
          onPress={() => setFolded(open ? [...folded, room] : folded.filter((r) => r !== room))}
          style={styles.fold}>
          <View style={[styles.icon, { backgroundColor: on ? 'rgba(232,180,74,0.18)' : theme.backgroundSelected }]}>
            <SymbolView name={roomIcon(room)} size={16} tintColor={on ? theme.tint : theme.textSecondary} />
          </View>
          <View style={styles.flex}>
            <ThemedText type="smallBold" numberOfLines={1}>{title}</ThemedText>
            <View style={styles.summary}>
              {reading?.occupied && <SymbolView name="person.fill" size={11} tintColor="#30D158" />}
              <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>{summary}</ThemedText>
            </View>
          </View>
          <SymbolView name={open ? 'chevron.down' : 'chevron.right'} size={13} tintColor={theme.textSecondary} />
        </Pressable>
        {pinnable && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={pinned ? `Remove ${room} from Home` : `Add ${room} to Home`}
            hitSlop={12}
            onPress={() => toggle(roomId(room))}>
            <FavouriteStar on={pinned} size={16} />
          </Pressable>
        )}
      </View>
      {open && (
        <View style={styles.grid}>
          {devices.map((e) => (
            <Tile key={e.entity_id} entity={e} width={tileWidth(width, fontScale)} onSettings={() => onSettings(e.entity_id)} />
          ))}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  section: { gap: Spacing.two },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 16, paddingRight: 14, overflow: 'hidden', borderWidth: StyleSheet.hairlineWidth, borderColor: 'transparent' },
  lit: { borderColor: 'rgba(232,180,74,0.35)' },
  glow: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(232,180,74,0.09)' },
  fold: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, paddingLeft: 12 },
  icon: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  summary: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: GAP },
});
