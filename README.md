# Kestrel

A native iPhone, iPad and Apple Watch app for [Home Assistant](https://www.home-assistant.io), with Mac, Windows and Android versions. It talks straight to your Home Assistant over your home network: no account, no analytics, and no cloud service except an optional relay for push alerts.

<p>
  <img src="docs/screenshots/iphone-home.png" alt="Home tab on iPhone" height="420">
  <img src="docs/screenshots/ipad-wall.png" alt="Wall dashboard on iPad in landscape" height="420">
</p>

<!-- Mac and Windows links name a version: update them with each mac-* / windows-* release. -->
<a href="https://apps.apple.com/app/id6847658480"><img src="https://img.shields.io/badge/Download_on_the-App_Store-000000?style=for-the-badge&logo=apple&logoColor=white" alt="Download on the App Store" height="40"></a>
<a href="https://github.com/rohanjariwala03/smart-home/releases/download/mac-1.0.1/Kestrel-1.0.1.dmg"><img src="https://img.shields.io/badge/Download_for-Mac-E8B44A?style=for-the-badge&logo=apple&logoColor=2A1A11" alt="Download Kestrel for Mac" height="40"></a>
<a href="https://github.com/rohanjariwala03/smart-home/releases/download/windows-1.0.1/Kestrel-Setup-1.0.1.exe"><img src="https://img.shields.io/badge/Download_for-Windows-0078D4?style=for-the-badge&logo=windows11&logoColor=white" alt="Download Kestrel for Windows" height="40"></a>
<a href="https://github.com/rohanjariwala03/smart-home/releases/latest/download/Kestrel.apk"><img src="https://img.shields.io/badge/Download-Android_APK-3DDC84?style=for-the-badge&logo=android&logoColor=white" alt="Download the Android APK" height="40"></a>
<a href="https://rohanjariwala.gumroad.com/l/kestrel-pro"><img src="https://img.shields.io/badge/Kestrel_Pro-$9.99_once-2A1A11?style=for-the-badge&logo=gumroad&logoColor=E8B44A" alt="Get Kestrel Pro on Gumroad" height="40"></a>

If it's useful to you, you can [buy me a coffee](https://buymeacoffee.com/rohanjariwala03) ☕

> Personal project, shared as is. It's built and tested around one house (Kasa, Govee over Matter, Ecobee, Echo, Blink, Google/Android TVs), so other setups may hit rough edges. Issues and pull requests are welcome.

## Features

- **Home:** the thermostat, weather and only what you star: devices, scenes and cameras.
- **Devices:** everything grouped by your Home Assistant areas, with a room-jump bar, room temperature and occupancy, and All off. Tap to switch, hold for quick actions (turn off in 30 minutes or an hour, favourite, settings), tap the name for the full settings sheet.
- **Timers, schedules and auto-off** for lights and switches. They're saved as ordinary Home Assistant automations, so they run with your phone off.
- **Scenes:** run any Home Assistant scene or script, or make your own in the app.
- **Cameras:** snapshots, live view with push-to-talk, motion clips, arming, and "who's at the door" alerts. When the doorbell rings, a **Live Activity** shows it on the Lock Screen and in the Dynamic Island for a few minutes; tap it for live view. Needs [Local Camera Vision](https://github.com/rohanjariwala03/ha-local-camera-vision) (Blink, RTSP and ONVIF cameras).
- **Status:** Home Assistant health and updates, offline devices, batteries, energy use.
- **Echo announcements** for the doorbell, motion and problems, with quiet hours. Needs [Alexa Media Player](https://github.com/alandtse/alexa_media_player).
- **Add and remove devices** without the Home Assistant app, including Matter pairing codes.
- **iPad wall dashboard** for a tablet by the door.
- **Home-screen and Lock Screen widgets, a Control Center toggle, Siri and Shortcuts, and an Apple Watch app** with a watch-face complication that runs your pinned scene in one tap.
- **Apple TV app** with your cameras, lights and scenes on the big screen (in [`tv/`](tv)).
- Dark mode, large text and VoiceOver.

Nothing is hard-coded: devices come from Home Assistant by type, so whatever you add there shows up in the app.

## Get it

- **App Store:** free, for iPhone, iPad and Apple Watch. [Open it on the App Store](https://apps.apple.com/app/id6847658480). You need Home Assistant reachable from your phone and iOS 18 or later.
- **Android (beta):** [download Kestrel.apk](https://github.com/rohanjariwala03/smart-home/releases/latest/download/Kestrel.apk) and open it on your phone; Android asks you to allow installing apps from your browser the first time. Needs Android 7 or later. It has the tabs, devices, cameras, scenes, schedules and the demo house. Not on Android yet: widgets, Siri, Apple Watch, the Live Activity, finding Home Assistant on the network (type its address), camera talk-back, and Kestrel push alerts (install the Home Assistant app on the phone for alerts). Updates: download the new APK and open it; it installs over the old one and keeps your sign-in.
- **Mac:** [download Kestrel-1.0.1.dmg](https://github.com/rohanjariwala03/smart-home/releases/download/mac-1.0.1/Kestrel-1.0.1.dmg), open it and drag Kestrel into Applications. Free, signed and notarized by Apple, for Apple silicon and Intel. It lives in the menu bar too, and shows your Kestrel push alerts. It checks for new versions when it opens.
- **Windows (beta):** [download Kestrel-Setup-1.0.1.exe](https://github.com/rohanjariwala03/smart-home/releases/download/windows-1.0.1/Kestrel-Setup-1.0.1.exe) and run it. Windows 10 or 11. It isn't code-signed yet, so the first time Windows SmartScreen says "Windows protected your PC": choose **More info › Run anyway**. It lives in the tray (by the clock), like the Mac app's menu bar.
- **Kestrel Pro** ($9.99 once, [Gumroad](https://rohanjariwala.gumroad.com/l/kestrel-pro)): more than one home, the energy bill, accent colours, and guest passes. On Mac, Windows and Android, paste the license key in Settings › Kestrel Pro; for guest passes, also in Home Assistant › Kestrel push › Configure. On iPhone everything is free. Android phones that used Kestrel before Pro came to Android keep it free. With cameras? The [Kestrel + Local Camera Vision bundle](https://rohanjariwala.gumroad.com/l/kestrel-camera-bundle) has both Pro keys for less.
- **Build it yourself:** the steps below.

## What you need to build it

- Home Assistant, reachable from your iPhone on your home Wi-Fi.
- A Mac with Xcode and Node.js.
- An Apple developer account. A free account can install the app on your own iPhone, but it has to be reinstalled every 7 days and can't receive push alerts. The paid Apple Developer Program ($99/year) removes both limits.
- An iPhone or iPad on iOS 18 or later.

## Install

1. Get the code and its packages:

   ```bash
   git clone https://github.com/rohanjariwala03/smart-home.git
   cd smart-home
   npm install
   ```

2. Create a file named `.env.local` in the project folder with your Apple team and a bundle id of your own:

   ```bash
   APPLE_TEAM_ID=ABCDE12345            # developer.apple.com › Account › Membership details
   BUNDLE_ID=com.yourname.smarthome    # any unique reverse-domain name
   ```

   The file is git-ignored, so your team id stays on your Mac.

3. Connect your iPhone with a cable (or pair it with Xcode over Wi-Fi), unlock it, and run:

   ```bash
   npx expo run:ios --device --configuration Release
   ```

   The first time, Xcode may ask you to sign in to your Apple account and trust the developer certificate on the phone (Settings › General › VPN & Device Management).

4. Open the app and go to Settings › Address & sign-in. The app looks for Home Assistant on your Wi-Fi: tap the one it finds, or type the address (for example `http://192.168.1.50:8123`). Then choose how to connect:

   - **Sign in with Home Assistant** (easiest): opens your Home Assistant's own login page. The app then keeps a long-lived token, listed in your Home Assistant profile under Security, where you can revoke it. This needs your Home Assistant to have internet access, because it checks [this page](https://rohanjariwala03.github.io/smart-home/) to confirm where to send you back.
   - **Or paste a token**: in Home Assistant, go to your profile › Security › Long-lived access tokens, create one, and paste it. Works with no internet at all.

Signing in as an admin user lets the app add devices, schedules and automations. If you only want control, a non-admin user is safer.

Expo Go can't run this app because of its widget, watch and native audio parts.

## Optional add-ons

| For | Install in Home Assistant |
|---|---|
| Cameras, live view, talk-back, clips, face alerts | [Local Camera Vision](https://github.com/rohanjariwala03/ha-local-camera-vision) (HACS) |
| Echo announcements | [Alexa Media Player](https://github.com/alandtse/alexa_media_player) (HACS) |
| Phone alerts with pictures | [Kestrel push](https://github.com/rohanjariwala03/ha-kestrel-push) (HACS, see below) |
| Govee scenes, music mode and DreamView | A Govee API key, entered in the app's Settings |

### Push alerts

1. Install [Kestrel push](https://github.com/rohanjariwala03/ha-kestrel-push) through HACS (⋮ › Custom repositories, add the repository as an Integration) and restart Home Assistant.
2. Add the **Kestrel push** integration and choose **Kestrel relay**. There's nothing else to fill in.
3. Open Kestrel on your iPhone and allow notifications. It registers itself with Home Assistant.

Apple only accepts alerts for Kestrel signed with Kestrel's push key, so the relay (in [`relay/`](relay)) holds that key and passes your Home Assistant's alerts on to Apple. It needs no account and stores nothing; Google Cloud, where it runs, keeps its usual request logs (time, IP address, result) for 30 days, never the alert itself. The pictures in alerts stay on your network; the alert only carries a link to them on your Home Assistant.

Building the app yourself? Choose **My own push key** instead: on developer.apple.com, create a key with Apple Push Notifications service (Certificates, Identifiers & Profiles › Keys), then enter your Team ID, the key's ID, the contents of the `.p8` file and your bundle id. Turn on "Development build" for apps installed from Xcode. The key stays in Home Assistant, never in the app or this repository.

The same integration puts up the doorbell's Live Activity (iOS 17.2 or later). Turn the doorbell's alert on in the app's Cameras tab. If you set the alert up before this feature existed, turn it off and on again so it picks it up. The Live Activity ends by itself after 3 minutes.

HACS tells you when Kestrel push has an update; keep it up to date along with the app, so both sides match.

## Using it away from home

The app only talks to the address you give it. To use it away from home, put your phone and Home Assistant on the same private network, for example with the [Tailscale add-on](https://github.com/hassio-addons/addon-tailscale) and the Tailscale app on your phone, or use Home Assistant Cloud. **Don't port-forward Home Assistant to the internet.**

## Privacy and security

- Your token is stored only in the iOS Keychain and is never logged or sent anywhere except your Home Assistant.
- The widget, Siri and the watch use a copy in a keychain group only this app can read.
- Camera, Alexa and Govee accounts stay in Home Assistant.
- Push alerts go from your Home Assistant through Kestrel's relay (or straight to Apple with your own key); see [Push alerts](#push-alerts). The app itself never talks to the relay.

## For developers

Expo SDK 57, React Native and Expo Router, with [`home-assistant-js-websocket`](https://github.com/home-assistant/home-assistant-js-websocket) for the connection. The widget, watch app and notification extension are Swift targets in `targets/` (via `@bacons/apple-targets`). The `ios/` folder is generated: native changes go in `app.json`, `app.config.js` and `plugins/`. There are no app tests; run `npx tsc --noEmit` and `npx expo lint` before sending a change.

Android uses the same code. iOS-only pieces have an Android stand-in: `src/components/symbol.tsx` maps SF Symbols to Material Symbols, and files ending in `.android.tsx` replace their SwiftUI versions. `android/` is generated and not committed. `scripts/release-android.sh` builds the signed APK in `dist/Kestrel.apk` for a GitHub release; it needs JDK 17, the Android SDK and the release keystore settings in `.env.local` (see the script).

### Code map

- `src/ha.tsx`: HA connection (via `home-assistant-js-websocket`: auth, reconnect, resubscribe), live entity and device registry, `call()` for services (resolves `false` on failure). Also decides what counts as a device: a switch on a camera, speaker, TV, light or fan (an Echo's Do Not Disturb, a Govee light's music mode) is a setting of that device, not a tile.
- `src/optimistic.ts`: switches and tiles flip the moment they're tapped and hold until HA reports the change (or 15 s), snapping back with an error buzz if the call fails.
- `src/app/index.tsx` + `src/favourites.tsx` + `components/favourites-sheet.tsx`: Home's favourites, kept in the Keychain. Edit opens a native SwiftUI list (drag to reorder). A copy in the shared keychain (`ha-favourites`) drives the widget when it isn't configured, puts favourites first in Siri's and Control Center's device lists, and goes to the watch.
- `src/app/devices.tsx` + `components/device-tile.tsx` + `components/device-sheet.tsx`: the Devices tab. Vacuums start or pause from the tile; an Echo plays or pauses. The sheet has the controls (light brightness, warmth and colour; vacuum dock, find and suction; TV power, volume, playback and input; Echo volume), rename, timers, schedules, other HA entities, alert switches, and Remove device.
- `components/device-extras.tsx` + `src/automations.ts`: fixed-id automations stored in HA, so they run with the phone off: timers (`smarthome_timer_*`, one-shot), away mode (`smarthome_away_*`), "When this turns on, also turn on…" (`smarthome_follow_*`, optionally only after dark), camera motion alerts (`smarthome_alert_*`), health alerts (`smarthome_health`) and announcements (`smarthome_announce`). Also activity history (HA `history/history_during_period`) and name & room editing.
- `src/schedules.ts` + `components/schedule-card.tsx`: schedules (time or sunrise/sunset, weekdays) and auto-off, saved as plain HA automations with `smarthome_*` ids, so they can also be edited in HA.
- `components/scene-list.tsx` + `src/scenes.ts` + `components/scene-editor.tsx`: run any HA scene or script, and make your own. App scenes are HA scripts (`script.smarthome_scene_*`), so Siri, widgets and the watch can run them. They can include TVs; Govee scenes ride in the script's variables and are applied by the app.
- `src/govee.tsx`: optional Govee cloud API key for scenes, music mode and DreamView on Matter-added Govee lights, which Matter doesn't expose.
- `src/app/cameras.tsx` + `components/camera-automations.tsx`: snapshots, motion, arming, per-camera alert switches, and automatic arming: at night (`smarthome_night_*`), when everyone leaves or returns (`smarthome_leave_*`, `smarthome_arrive_*`, from `zone.home`), and motion turns on lights (`smarthome_motionlight_*`). `smarthome://cameras?live=<slug>` opens a camera's live view; motion and doorbell alerts link there.
- `src/components/live-view.tsx`: gets a 10-minute token from Blink Instant Events (`/api/blink_instant_events/cameras/<slug>`) and plays its HLS stream (`/hls/index.m3u8`) in expo-video with the app's own controls. Hold the mic to talk: `modules/mic-stream` (local Expo module, Swift) streams 16-bit PCM to its `/ptt` WebSocket. Also camera settings (`/controls`), Record (`/last-liveview.mp4`) and full screen. `src/orientation.ts` keeps the app portrait and unlocks rotation on video screens.
- `components/clips.tsx`: the last 30 days of motion clips from the `/api/blink_instant_events/clips` API, to play or share.
- `components/live-grid.tsx` + `components/camera-strip.tsx`: all cameras live at once, and the camera row on Home.
- `src/app/status.tsx` + `components/energy-card.tsx`: health (HA version and updates, Blink connection and last poll, offline devices, batteries), per-camera health, and energy (live W, daily kWh from HA statistics). Its switch turns on the `smarthome_health` phone alert; each device can be muted from its sheet.
- `components/announce-settings.tsx`: Echo announcements for the doorbell, camera motion and home problems, with quiet hours. Each camera and device has its own Announce on Echo switch (on by default). The card lists anything that would stop an alert from being spoken, with one-tap fixes.
- `src/setup.ts` + `components/add-device.tsx` + `components/remove-devices.tsx`: add devices without the HA app (HA's discovered list, any integration by brand using HA's own setup forms, Matter pairing code over Wi-Fi) and remove them. Integrations that can't delete a device get it disabled instead. Brand-new Matter devices still pair over Bluetooth in the HA app.
- `targets/widget/Widget.swift`: home-screen widget (small, medium, large), Lock Screen widget, and a Control Center toggle (iOS 18). Taps run App Intents that call HA's REST API with the creds the app copies to the shared keychain group. Refreshes every 15 minutes and after each tap.
- `targets/widget/_shared/Home.swift`: the HA REST client and App Intents, compiled into both the app and the widget. Siri and Shortcuts use them ("Turn off <device> for an hour in Smart Home"). `plugins/with-app-shortcuts.js` registers device names with Siri at launch.
- `targets/watch/`: Apple Watch app (SwiftUI): camera snapshots with the doorbell first, device toggles, scenes, calling HA's REST API. `_shared/WatchSync.swift` hands it the URL, token and favourites over WatchConnectivity. It needs the iPhone nearby on home Wi-Fi.
- `plugins/with-scene-lifecycle.js`: the iOS 27 SDK requires the UIScene lifecycle, and Expo 57's template doesn't use it yet.

### Hub watchdog (Mac + UTM only)

If you run Home Assistant OS in a [UTM](https://mac.getutm.app) virtual machine on a Mac, `scripts/hub-watchdog.sh` keeps it running. Every 2 minutes, on your home network, it starts the VM if it's stopped, restarts it after about 6 minutes of Home Assistant not answering (at most once per 20 minutes), and copies Home Assistant's newest backup to `~/Home Assistant Backups`, keeping 7.

1. Create `scripts/hub-watchdog.env` (git-ignored):

   ```bash
   VM="Home Assistant"          # the UTM VM's name or id
   HA=http://192.168.1.50:8123  # Home Assistant's address
   GATEWAY=192.168.1.1          # your router; the script does nothing on other networks
   ```

2. In `scripts/com.smarthome.hub-watchdog.plist`, change `/path/to/smart-home` to where you cloned this repo, then:

   ```bash
   cp scripts/com.smarthome.hub-watchdog.plist ~/Library/LaunchAgents/
   launchctl load ~/Library/LaunchAgents/com.smarthome.hub-watchdog.plist
   ```

## License

MIT, see [LICENSE](LICENSE). Not affiliated with Home Assistant, Apple, Amazon, Blink or Govee.
