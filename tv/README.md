# Kestrel for Apple TV

A SwiftUI tvOS app: clock and greeting, weather, inside temperature, today's calendar events, doors and windows left open, leaks and smoke, room temperatures and humidity, camera pictures (select one for full screen), scenes, and lights, fans, switches, blinds, locks and garage doors. It talks to Home Assistant over its REST API.

Locks and garage doors only lock and close from the TV. Unlocking and opening stay on the phone. A cover that doesn't say it's a blind counts as a door, and a switch named like a garage, gate or door opener can't be pressed from the TV.

## Run it

Open `tv/KestrelTV.xcodeproj` in Xcode, pick an Apple TV or a tvOS simulator, and Run. Under Signing & Capabilities, set your team and, if you're building your own copy, change the bundle identifier to your own (the one in the project is Kestrel's).

## Connect

The TV finds Home Assistant on the network, or you type the address. For the token, on the iPhone go to Kestrel › Settings › Apple TV › Copy a token for Apple TV. Then select the token field on the TV and paste with the keyboard that appears on the iPhone.

No Home Assistant? "Try a demo home" on the sign-in screen opens a made-up home. Taps change it on that TV only, and camera pictures need the internet.

## Release

The TV app has the same bundle identifier as the iPhone app, so on the App Store it's one app with an Apple TV version (Universal Purchase), not a second listing.

1. In App Store Connect, open Kestrel, add the **tvOS** platform (+ next to iOS App in the sidebar) and make version 1.0.
2. Run `tv/release.sh`. It archives with the team in `APPLE_TEAM_ID` (from `.env.local`), sets the build number to the current time and uploads. Xcode must be signed in to the Apple account.
3. Once the build has processed, test it in TestFlight on the Apple TV, then pick it on the tvOS 1.0 page with the text and screenshots below and submit.

The icon layers and Top Shelf images are made from `assets/images/icon.png` by `tv/make-art.swift`.

### App Store text (tvOS version page)

**Promotional text:** Your cameras, scenes and lights on the big screen. Kestrel for Apple TV shows the time, weather, today's calendar and live cameras from the Home Assistant you already run.

**Description:**

Kestrel puts your Home Assistant on your TV.

• A clock, the weather, the temperature inside and today's calendar, readable from the couch
• Doors and windows left open, leaks and smoke at a glance, plus each room's temperature and humidity
• Camera pictures that refresh as you watch; select one for live video full screen
• Scenes in one click: Movie Night without finding your phone
• Lights, fans, switches and blinds. Locks and garage doors can be locked and closed from the TV, but opening the house stays on your phone

Sign-in is quick: the TV finds Home Assistant on your network, and the iPhone app makes a token you paste with the iPhone keyboard. Kestrel talks directly to your Home Assistant. No account, no Kestrel cloud, no tracking.

Kestrel needs a Home Assistant server on your network. Kestrel is an independent app and is not affiliated with or endorsed by Home Assistant or the Open Home Foundation.

**What's New:** Kestrel is now on Apple TV.

**App Review notes:** Kestrel controls a Home Assistant server that the user runs themselves. To review it without one, select "No Home Assistant? Try a demo home" on the first screen. The demo home is made up and lives on the TV. Live video needs real cameras, so in the demo a camera opens to its picture instead. "Leave the demo" at the bottom of the dashboard returns to sign-in.

**Screenshots:** 1 to 10 at 1920 × 1080 (or 3840 × 2160), from the demo home: the dashboard top (clock, weather, cameras), a camera full screen, and the devices grid.
