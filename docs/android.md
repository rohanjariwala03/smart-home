# Android checklist

Kestrel is an Expo (React Native) app, so most of it already runs on Android: every screen in `src/`, the Home
Assistant connection (`src/ha.tsx`), demo mode, live view (expo-video plays the HLS stream), scenes, schedules and
the wall dashboard logic. These parts are iPhone-only today and need an Android version or a fallback.

Build with `npx expo run:android` (a development build; Expo Go can't load the local modules). `android/` is
generated, so configure it through `app.json` and config plugins, not by hand.

## Must have for a first beta

- [ ] **Icons (SF Symbols).** 17 files use `SymbolView` from expo-symbols and about 60 different symbol names are passed
  as `icon=` (Chip, Pill, tiles). SF Symbols don't exist on Android. Give `SymbolView` an Android fallback
  (expo-symbols' `fallback` prop, or one small `Icon` component that maps each SF name to a Material icon).
- [ ] **Tab bar icons.** `src/components/app-tabs.tsx` uses `NativeTabs.Trigger.Icon sf="..."`. Add the Android
  variant (`md=` / drawable) for Home, Devices, Cameras, Status and Settings.
- [ ] **Finding Home Assistant on the network.** `modules/ha-discovery` is Swift only (Bonjour,
  `_home-assistant._tcp`). Add an Android implementation with `NsdManager`, or hide the "Search again" chip on Android
  and rely on typing the address.
- [ ] **Push-to-talk.** `modules/mic-stream` is Swift only (AVAudioEngine → websocket). Android needs `AudioRecord` at
  the same sample rate and frame size, plus the `RECORD_AUDIO` permission. Until then, hide the talk button on Android.
- [ ] **Sign in with Home Assistant.** `src/sign-in.ts` returns to `smarthome://auth`. Check expo-web-browser's auth
  session returns to the app on Android (it uses a Custom Tab) and that the scheme is in the Android intent filters.
- [ ] **Stored token.** `SHARED_KEYCHAIN` (`src/ha.tsx`) sets an iOS keychain access group. expo-secure-store ignores it
  on Android, which is fine, but the widget copy (`ha-widget`) has no reader there until there is an Android widget.
- [ ] **Store listing basics.** Adaptive icon is already set (`assets/images/android-icon-*.png`, background
  `#0F1114`). Add a Play Store feature graphic and phone screenshots.

## Later (not needed for the first beta)

- [ ] **Alerts.** Push goes through the Home Assistant custom integration in github.com/rohanjariwala03/ha-kestrel-push
  (`smarthome_push`), which talks to Apple (APNs). Android needs Firebase Cloud Messaging: register the FCM token in
  `src/push.tsx` and teach the integration to send through FCM. Until then, Home Assistant's own Companion app can
  send Android alerts.
- [ ] **Home-screen widget.** `targets/widget` is SwiftUI (WidgetKit). Android needs a Glance or RemoteViews widget
  (for example via `react-native-android-widget`).
- [ ] **Watch.** `targets/watch` is watchOS. A Wear OS app is a separate project; skip it for now.
- [ ] **Siri and Shortcuts.** `plugins/with-app-shortcuts.js` and the App Intents in `targets/widget/_shared/Home.swift`
  are iOS only. Android's equivalent is App Actions / shortcuts; optional.
- [ ] **Doorbell Live Activity and rich notifications.** `targets/notification` and Live Activities are iOS only.
- [ ] **Tablets.** `src/orientation.ts` decides "iPad" from the platform; make the wall dashboard work on Android tablets
  by checking screen size instead.

## Already fine on Android

- Expo Router screens and navigation, theme, demo mode (`src/demo.ts`)
- Home Assistant websocket connection, services, scenes, schedules (REST)
- Camera snapshots, clips and live view (expo-video)
- Splash screen and adaptive icon (`app.json`)
- `plugins/with-scene-lifecycle.js` only edits the iOS AppDelegate, so it does nothing on Android
