import type { HassEntity } from 'home-assistant-js-websocket';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';

import { SymbolView } from '@/components/symbol';
import { degrees } from '@/climate';
import { GAP, Tile, tileWidth } from '@/components/device-tile';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { FavouriteStar, useFavourites } from '@/favourites';

/** A pinned room is kept in the favourites list as `room:<area name>`; the widget and watch skip ids they don't know. */
export const roomId = (room: string) => `room:${room}`;
export const roomOf = (id: string) => (id.startsWith('room:') ? id.slice(5) : undefined);

/** One room's header (name, someone there, temperature, ☆ to pin it to Home) and its device tiles. */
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
  return (
    <View style={styles.section} onLayout={onLayout && ((e) => onLayout(e.nativeEvent.layout.y))}>
      <View style={styles.header}>
        <ThemedText type="smallBold" themeColor="textSecondary" style={styles.flex}>
          {title}
        </ThemedText>
        {reading?.occupied && <SymbolView name="person.fill" size={13} tintColor="#30D158" accessibilityLabel="Someone is there" />}
        {reading?.temperature !== undefined && (
          <ThemedText type="smallBold" themeColor="textSecondary">
            {degrees(reading.temperature)}
          </ThemedText>
        )}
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
      <View style={styles.grid}>
        {devices.map((e) => (
          <Tile key={e.entity_id} entity={e} width={tileWidth(width, fontScale)} onSettings={() => onSettings(e.entity_id)} />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  section: { gap: Spacing.two },
  header: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: GAP },
});
