import type { HassEntity } from 'home-assistant-js-websocket';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { allDevices, domainOf, ICONS } from '@/components/device-tile';
import { Modal } from '@/components/modal';
import { roomId, roomOf } from '@/components/room-section';
import { SymbolView, type SFSymbol } from '@/components/symbol';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { useFavourites } from '@/favourites';
import { listsOf } from '@/todo';
import { camerasOf, name, scenesOf, useHA } from '@/ha';
import { useTheme } from '@/hooks/use-theme';

const icon = (e: HassEntity): SFSymbol => (domainOf(e) === 'camera' ? 'video.fill' : (ICONS[domainOf(e)] ?? 'power'));

/** Android version of favourites-sheet.tsx (SwiftUI's editable List is iOS only): arrows reorder, ⊖ removes, ⊕ adds. */
export function FavouritesSheet({ onClose }: { onClose: () => void }) {
  const theme = useTheme();
  const { entities, devices, areas } = useHA();
  const { favourites = [], toggle, save } = useFavourites();
  const known = (id: string) => !!entities[id] || roomOf(id) !== undefined;
  const pinned = favourites.filter(known);
  const rooms = [...new Set(Object.values(areas))].sort().filter((r) => !favourites.includes(roomId(r)));
  const sections: [string, HassEntity[]][] = [
    ['Cameras', camerasOf(entities)],
    ['Devices', allDevices(entities, devices)],
    ['Scenes', scenesOf(entities)],
    ['Lists', listsOf(entities)],
  ];

  const move = (i: number, by: number) => {
    const next = [...pinned];
    [next[i], next[i + by]] = [next[i + by], next[i]];
    save([...next, ...favourites.filter((id) => !known(id))]);
  };

  const Btn = ({ sym, label, onPress, color = theme.textSecondary }: { sym: SFSymbol; label: string; onPress: () => void; color?: string }) => (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} hitSlop={8}>
      <SymbolView name={sym} size={22} tintColor={color} />
    </Pressable>
  );

  const Row = ({ sym, title, children }: { sym: SFSymbol; title: string; children: React.ReactNode }) => (
    <View style={[styles.row, { borderColor: theme.backgroundSelected }]}>
      <SymbolView name={sym} size={20} tintColor={theme.textSecondary} />
      <ThemedText style={styles.flex} numberOfLines={1}>
        {title}
      </ThemedText>
      {children}
    </View>
  );

  return (
    <Modal visible animationType="slide" onRequestClose={onClose}>
      <ThemedView style={styles.flex}>
        <View style={styles.header}>
          <ThemedText type="subtitle" style={styles.flex}>
            Favourites
          </ThemedText>
          <Pressable onPress={onClose} accessibilityRole="button" hitSlop={12}>
            <ThemedText type="linkPrimary">Done</ThemedText>
          </Pressable>
        </View>
        <ScrollView contentContainerStyle={styles.list}>
          <ThemedText type="smallBold" themeColor="textSecondary" style={styles.section}>
            ON HOME
          </ThemedText>
          {pinned.length === 0 && <ThemedText themeColor="textSecondary">Nothing yet. Add some below.</ThemedText>}
          {pinned.map((id, i) => (
            <Row key={id} sym={roomOf(id) !== undefined ? 'square.grid.2x2.fill' : icon(entities[id])} title={roomOf(id) ?? name(entities[id])}>
              {i > 0 && <Btn sym="chevron.up" label="Move up" onPress={() => move(i, -1)} />}
              {i < pinned.length - 1 && <Btn sym="chevron.down" label="Move down" onPress={() => move(i, 1)} />}
              <Btn sym="xmark.circle" label="Remove" color="#FF453A" onPress={() => toggle(id)} />
            </Row>
          ))}

          {rooms.length > 0 && (
            <>
              <ThemedText type="smallBold" themeColor="textSecondary" style={styles.section}>
                ADD ROOMS
              </ThemedText>
              {rooms.map((r) => (
                <Row key={r} sym="square.grid.2x2.fill" title={r}>
                  <Btn sym="plus.circle.fill" label={`Add ${r}`} color="#30D158" onPress={() => toggle(roomId(r))} />
                </Row>
              ))}
            </>
          )}

          {sections.map(([title, list]) => {
            const rest = list.filter((e) => !favourites.includes(e.entity_id));
            return (
              rest.length > 0 && (
                <View key={title}>
                  <ThemedText type="smallBold" themeColor="textSecondary" style={styles.section}>
                    {`ADD ${title.toUpperCase()}`}
                  </ThemedText>
                  {rest.map((e) => (
                    <Row key={e.entity_id} sym={icon(e)} title={name(e)}>
                      <Btn sym="plus.circle.fill" label={`Add ${name(e)}`} color="#30D158" onPress={() => toggle(e.entity_id)} />
                    </Row>
                  ))}
                </View>
              )
            );
          })}
        </ScrollView>
      </ThemedView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, padding: Spacing.three },
  list: { paddingHorizontal: Spacing.three, paddingBottom: Spacing.five },
  section: { marginTop: Spacing.four, marginBottom: Spacing.two },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three, paddingVertical: Spacing.two, borderBottomWidth: StyleSheet.hairlineWidth },
});
