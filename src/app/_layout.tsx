import { DarkTheme, DefaultTheme, router, ThemeProvider } from 'expo-router';
import * as ScreenOrientation from 'expo-screen-orientation';
import * as SecureStore from 'expo-secure-store';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';

import { useColorScheme } from '@/hooks/use-color-scheme';
import '@/appearance'; // applies the saved light/dark choice at launch
import { ActionSheetHost } from '@/components/action-sheet';
import AppTabs from '@/components/app-tabs';
import { HalloweenSounds } from '@/components/halloween';
import { ProSheet } from '@/components/pro-sheet';
import { Welcome } from '@/components/welcome';
import { DEMO_FAVOURITES, isDemo } from '@/demo';
import { useFavourites } from '@/favourites';
import { HAProvider, useHA } from '@/ha';
import { isPad } from '@/orientation';
import { Push } from '@/push';
import { starterFavourites } from '@/starter';

const STARTER = 'starter-favourites';

// The phone starts portrait; an iPad turns freely (it may hang on a wall sideways).
if (isPad) ScreenOrientation.unlockAsync();

export default function TabLayout() {
  const colorScheme = useColorScheme();
  return (
    <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
      <HAProvider>
        <StatusBar style="auto" />
        <AppTabs />
        <Push />
        <FirstRun />
        <Welcome />
        <ActionSheetHost />
        <ProSheet />
        {isPad && <HalloweenSounds />}
      </HAProvider>
    </ThemeProvider>
  );
}

/** Starter pins for the demo house and for a newly connected Home Assistant. (Before that, Welcome covers the tabs.) */
function FirstRun() {
  const { status, creds, entities, devices: registry, areas } = useHA();
  const demo = isDemo(creds);
  const { favourites, save } = useFavourites();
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
