import { DarkTheme, DefaultTheme, router, ThemeProvider } from 'expo-router';
import * as ScreenOrientation from 'expo-screen-orientation';
import * as SecureStore from 'expo-secure-store';
import { useEffect } from 'react';
import { Appearance, useColorScheme } from 'react-native';

import AppTabs from '@/components/app-tabs';
import { HalloweenSounds } from '@/components/halloween';
import { DEMO_FAVOURITES, isDemo } from '@/demo';
import { useFavourites } from '@/favourites';
import { HAProvider, useHA } from '@/ha';
import { isPad } from '@/orientation';
import { Push } from '@/push';
import { starterFavourites } from '@/starter';

const STARTER = 'starter-favourites';

// Always dark for now, whatever the iPhone or iPad is set to (native sheets and pickers too).
Appearance.setColorScheme('dark');
// The phone starts portrait; an iPad turns freely (it may hang on a wall sideways).
if (isPad) ScreenOrientation.unlockAsync();

export default function TabLayout() {
  const colorScheme = useColorScheme();
  return (
    <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
      <HAProvider>
        <AppTabs />
        <Push />
        <FirstRun />
        {isPad && <HalloweenSounds />}
      </HAProvider>
    </ThemeProvider>
  );
}

/** Nothing to show until Home Assistant is set up: open Settings, where the app is already looking for it. */
function FirstRun() {
  const { status, creds, entities, devices: registry, areas } = useHA();
  const demo = isDemo(creds);
  const { favourites, save } = useFavourites();
  useEffect(() => {
    if (status === 'no-config') setTimeout(() => router.navigate('/settings'));
  }, [status]);
  // The demo house opens with a few things pinned, so Home isn't empty.
  useEffect(() => {
    if (demo && favourites?.length === 0) {
      save(DEMO_FAVOURITES);
      router.navigate('/');
    }
  }, [demo, favourites, save]);
  // A real Home Assistant gets a starter Home the first time it connects (once ever: a Home emptied on purpose stays
  // empty). It waits for the device registry, which tells a camera's settings switches from real devices.
  const ready =
    !demo && status === 'ready' && favourites?.length === 0 && Object.keys(registry).length > 0 && Object.keys(entities).length > 0;
  useEffect(() => {
    if (!ready) return;
    SecureStore.getItemAsync(STARTER).then((done) => {
      const pick = starterFavourites(entities, registry, areas);
      if (done || !pick.length) return;
      SecureStore.setItemAsync(STARTER, '1');
      save(pick);
    });
    // Only when it becomes ready: later state changes don't matter.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);
  return null;
}
