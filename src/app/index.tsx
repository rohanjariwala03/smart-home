import { router, useRootNavigationState } from 'expo-router';
import type { HassEntity } from 'home-assistant-js-websocket';
import { useEffect, useState } from 'react';
import { Alert, Platform, ScrollView, Settings, StyleSheet, useWindowDimensions, View } from 'react-native';

import { CameraStrip } from '@/components/camera-strip';
import { Chip } from '@/components/chip';
import { active, allDevices, domainOf, GAP, ICONS, Placeholders, Tile, tileWidth } from '@/components/device-tile';
import { DeviceSheet } from '@/components/device-sheet';
import { roomOf, RoomSection } from '@/components/room-section';
import { Sky } from '@/components/sky';
import { FavouritesSheet } from '@/components/favourites-sheet';
import { Glance } from '@/components/glance';
import { HalloweenCard, halloweenSeason } from '@/components/halloween';
import { Notices, PeopleCard, SecurityCard } from '@/components/home-cards';
import { ListCard } from '@/components/lists';
import { RightNow } from '@/components/right-now';
import { Card, Screen } from '@/components/screen';
import { ThemedText } from '@/components/themed-text';
import { ThermostatCard } from '@/components/thermostat';
import { useGreeting, useWallDashboard, Wall } from '@/components/wall';
import { WeatherCard } from '@/components/weather';
import { Spacing } from '@/constants/theme';
import { roomReadings } from '@/climate';
import { useFavourites } from '@/favourites';
import { byDomain, camerasOf, name, useHA } from '@/ha';
import { runScene } from '@/scenes';

// An iPad gets the wall dashboard (unless it's turned off in Settings); the phone always gets its favourites list.
// Screenshots: `xcrun simctl launch <device> <bundle id> -KestrelDemo YES -KestrelOpen /devices` opens that screen
// without tapping (simctl openurl now asks "Open in Kestrel?" first). Launch arguments aren't saved.
const launchPath = Platform.OS === 'ios' ? (Settings.get('KestrelOpen') as string | undefined) : undefined;

// A scene that ran in the last few hours is "the mode the house is in".
const recent = (ms: number) => Date.now() - ms < 6 * 3600e3;

export default function Home() {
  const navReady = !!useRootNavigationState()?.key;
  useEffect(() => {
    if (launchPath && navReady) router.navigate(launchPath as never);
  }, [navReady]);
  const [wall] = useWallDashboard();
  return wall ? <Wall /> : <HomeScreen />;
}

// The thermostat, then only what you've starred: cameras, scenes and devices. Everything else is on the Devices and
// Cameras tabs.
function HomeScreen() {
  const { conn, call, entities, devices: registry, areas, status } = useHA();
  const { favourites } = useFavourites();
  const [detail, setDetail] = useState<string>();
  const [editing, setEditing] = useState(false);
  const { width, fontScale } = useWindowDimensions();
  const hello = useGreeting();

  const on = allDevices(entities, registry).filter(active).length;
  const pinned = (favourites ?? []).flatMap((id) => (entities[id] ? [entities[id]] : []));
  const isCamera = (e: HassEntity) => domainOf(e) === 'camera';
  // The cameras the strip shows (not Local Camera Vision's helpers), as on the Wall.
  const shown = camerasOf(entities, registry);
  const cameras = pinned.filter((e) => shown.includes(e)).map((e) => e.entity_id);
  const scenes = pinned.filter((e) => ['scene', 'script'].includes(domainOf(e)));
  // The scene run last (a scene's state is when it last ran; a script keeps last_triggered), if that was today-ish.
  const ran = (e: HassEntity) => Date.parse(domainOf(e) === 'script' ? e.attributes.last_triggered : e.state) || 0;
  const latest = scenes.reduce<HassEntity | undefined>((a, b) => (!a || ran(b) > ran(a) ? b : a), undefined);
  const current = latest && recent(ran(latest)) ? latest.entity_id : undefined;
  const lists = pinned.filter((e) => domainOf(e) === 'todo');
  const thermostat = byDomain(entities, 'climate')[0];
  const devices = pinned.filter((e) => !isCamera(e) && !scenes.includes(e) && !lists.includes(e) && e !== thermostat);
  // Whole rooms pinned from Devices (☆ by a room's name) or the favourites editor: always every device in them.
  const rooms = (favourites ?? []).flatMap((id) => roomOf(id) ?? []);
  const everything = allDevices(entities, registry);
  const readings = roomReadings(entities, registry, areas);
  // Favourites are known before their states arrive: grey tiles hold their places meanwhile.
  const loading = !Object.keys(entities).length && ['loading', 'connecting', 'disconnected'].includes(status);

  return (
    <Screen
      backdrop={<Sky />}
      title={hello}
      subtitle={loading ? undefined : on ? `${on} ${on === 1 ? 'device' : 'devices'} on` : 'Everything is off'}
      action={<Chip icon="star" label="Edit" onPress={() => setEditing(true)} />}>
      <Glance />
      <Notices />
      {thermostat && <ThermostatCard entity={thermostat} onPress={() => setDetail(thermostat.entity_id)} />}
      <WeatherCard />
      {halloweenSeason() && <HalloweenCard />}
      <RightNow skip={favourites} />
      <View style={styles.pair}>
        <View style={styles.half}>
          <SecurityCard />
        </View>
        <View style={styles.half}>
          <PeopleCard />
        </View>
      </View>

      {favourites && pinned.length === 0 && rooms.length === 0 && !loading && (
        <Card>
          <ThemedText type="smallBold">Pin what you use most</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            Star cameras, devices, scenes, lists and whole rooms to see them here. Everything else stays on the Devices
            and Cameras tabs.
          </ThemedText>
          <View style={styles.row}>
            <Chip icon="star.fill" label="Choose favourites" onPress={() => setEditing(true)} />
            <Chip icon="lightbulb.fill" label="All devices" onPress={() => router.navigate('/devices')} />
          </View>
        </Card>
      )}

      {cameras.length > 0 && <CameraStrip ids={cameras} />}

      {scenes.length > 0 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
          {scenes.map((s) => (
            <Chip
              key={s.entity_id}
              icon={ICONS[domainOf(s)]}
              label={name(s)}
              selected={s.entity_id === current}
              onPress={() => runScene(conn, call, s.entity_id).catch((e) => Alert.alert('Scene failed', e?.message ?? String(e)))}
            />
          ))}
        </ScrollView>
      )}

      {lists.map((l) => (
        <ListCard key={l.entity_id} entity={l} />
      ))}

      {loading && !!favourites?.length && (
        <View style={styles.grid}>
          <Placeholders count={Math.min(favourites.length, 8)} width={tileWidth(width, fontScale)} />
        </View>
      )}

      {devices.length > 0 && (
        <View style={styles.grid}>
          {devices.map((e) => (
            <Tile key={e.entity_id} entity={e} width={tileWidth(width, fontScale)} onSettings={() => setDetail(e.entity_id)} />
          ))}
        </View>
      )}

      {rooms.map((room) => (
        <RoomSection
          key={room}
          room={room}
          devices={everything.filter((e) => areas[e.entity_id] === room)}
          reading={readings[room]}
          pinnable
          onSettings={setDetail}
        />
      ))}

      {editing && <FavouritesSheet onClose={() => setEditing(false)} />}
      {detail && entities[detail] && <DeviceSheet entity={entities[detail]} onClose={() => setDetail(undefined)} />}
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  chips: { gap: Spacing.two },
  // Security and People side by side when there's room (iPad, Mac), stacked on a phone.
  pair: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.three },
  half: { flexGrow: 1, flexBasis: 320 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: GAP },
});
