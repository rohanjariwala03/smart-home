# App Store listing (draft)

Character limits are Apple's. Don't use "Home Assistant" in the app name, subtitle or icon (it's the Open Home
Foundation's trademark); naming it in the description to say what Kestrel works with is fine.

## Name (30)

Kestrel: Smart Home Control

## Subtitle (30)

Fast native app for your hub

## Promotional text (170, can change any time)

Your lights, cameras and scenes open instantly. Kestrel is a native app for the Home Assistant you already run: no web
dashboards, no YAML, nothing in the cloud.

## Description (4000)

Kestrel is a fast, native iPhone, iPad, Apple Watch and Apple TV app for Home Assistant.

It opens straight to the things you use: no web dashboard to load, no YAML to write. Sign in with your Home Assistant's
own login page and your devices, rooms and cameras are already there, with Home filled in with your cameras, scenes,
locks and lights.

INSTANT CONTROL
• Lights, colours, fans, switches, TVs and speakers, grouped by room, with search
• Locks, garage doors, gates, blinds and shutters, with a confirmation before anything opens
• Alarm panels with their code and every arm mode, and water valves
• Robot vacuums and lawn mowers: start, pause and dock
• To-do and shopping lists on Home: tick things off and add items
• Pin your favourites to Home and switch everything off in one tap
• "Right now": what's worth a tap at this hour, like Good Morning, closing the blinds at dusk or locking up at night
• Thermostat control with heat, cool and auto ranges

CAMERAS
• Live view from any Home Assistant camera, recent clips and snapshots
• Two-way talk on supported cameras
• A doorbell press can open the camera straight away

SCENES, SCHEDULES AND ALERTS, NO YAML
• Make scenes and schedules in the app
• Auto-close the garage, auto-lock the door, and get told when either is left open
• See who unlocked the door and when the garage opened over the last 24 hours
• They're saved as normal Home Assistant scenes and automations, so they keep running when your phone is off

EVERYWHERE YOU ARE
• Home-screen widgets and Control Center controls
• An Apple Watch app with your favourites
• Siri: "Turn off the lamp in Kestrel"
• An Apple TV app: clock, weather, today's calendar, live cameras and scenes on the big screen
• Home and away addresses: uses your home connection when it can and switches by itself when you leave

MADE FOR THE WALL
• On iPad, a wall dashboard with glass tiles, a clock, weather and cameras that fades to a clock when nobody's around
• Works with Guided Access to keep the iPad on Kestrel

PRIVATE BY DESIGN
• Kestrel talks directly to your Home Assistant. No account, no Kestrel cloud, no tracking.
• Your sign-in is kept in the iOS Keychain and can be revoked from your Home Assistant profile at any time.

TRY IT FIRST
• No Home Assistant yet? Tap "Try the demo house" on the welcome screen to look around.

ALSO INCLUDED
• Guest passes: a link for a cleaner, dog walker or guest that works only the devices you pick, until it ends
• More than one home: the cottage or your parents' place, one tap apart
• Teach the cameras more than 3 faces
• Energy bill: this month's cost so far and which devices use the most
• Accent colours and app icons
Kestrel is free, with no ads and no subscriptions. Privacy: https://rohanjariwala.web.app/kestrel/privacy/
<!-- When Pro goes on sale (SELLING in src/pro.tsx): heading "KESTREL PRO (OPTIONAL)", plus "Everything else in Kestrel is
free. Kestrel Pro is $2.99 a month or $19.99 a year, with a 7-day free trial for new subscribers. Payment is charged to
your Apple ID when you confirm (after the trial, if you have one). It renews automatically unless cancelled at least 24
hours before the end of the period, in Settings › Apple ID › Subscriptions. Terms of Use:
https://www.apple.com/legal/internet-services/itunes/dev/stdeula/" -->

Kestrel needs a Home Assistant server (2025.1 or newer recommended) on your network or reachable remotely. Kestrel is
an independent app and is not affiliated with or endorsed by Home Assistant or the Open Home Foundation.

## Keywords (100, comma separated, no spaces needed)

smart home,home automation,lights,lock,garage,thermostat,camera,doorbell,widget,dashboard,hass,iot

## What's New

1.1.5:

- A new thermostat: a round dial you drag to set the temperature, with both set points on one ring in Heat/Cool. The Home card shows a small dial too.
- Renaming a device now replaces its name instead of adding the new name after the old one (seen with Matter switches).

1.1.0:

- More than one home: switch between the cottage and your parents' place in one tap.
- Teach the cameras as many faces as you like, and pick an accent colour and app icon.
- Guest passes: send a link that opens chosen locks, lights and doors until it expires. Needs Kestrel push 1.1.
- Energy bill: this month's cost so far, an estimate for the month, and the devices that used the most.
- To-do and shopping lists: tick things off, add items and see what's due, right on Home. Works with Home Assistant's Shopping List, Local To-do, Todoist, Google Tasks and other lists.
- Robot lawn mowers: start, pause and send them back to the dock, with their battery.
- Widgets and Control Center controls update as soon as you leave the app, not up to 15 minutes later.
- Rooms, names and new devices you change in Home Assistant show up right away, without reopening the app.

1.0.4:

- Home's sky follows the sun: dawn, day, sunset and night behind your greeting, with rain or snow when it's falling.
- Press and hold a light, blind or fan for a big slider: drag to set brightness, position or speed.
- Devices that are on now glow in their own colour, so you can see what's on at a glance.
- Rooms are cards: see how many devices are on and the temperature, and tap to fold a room away.
- Camera pictures on Home refresh by themselves and show what was last seen, like "Person · 2 min ago". Choose how often in Settings.
- The thermostat card says what its numbers mean: "Heat to" and "Cool to".
- A slimmer weather row, and Apple Weather when Home Assistant has no weather set up.

1.0.3:

- Hub offline? Kestrel now tells you when iOS is blocking it from your home network, with a button to turn it on in Settings.
- It also spots a Home Assistant address that's missing :8123.

1.0.2:

- New app icon.
- Light mode: Kestrel now follows your iPhone's light or dark setting. Pick Light or Dark for Kestrel alone in Settings › Appearance.
- Fixed: after you starred or unstarred something, a screen opened afterwards could still show the old Home list.

1.0.1:

- Opens instantly: your home shows right away, as you left it, while Kestrel reconnects.
- Pin whole rooms to Home: tap the star next to a room in Devices, or add rooms in Edit.
- Invite family: Settings › Invite family sends them the app and how to sign in.
- A welcome screen: sign in with Home Assistant or try the demo house.
- Set up push alerts from the app: Kestrel push now installs from HACS.
- A clearer message when Home Assistant isn't answering.

1.0: The first release of Kestrel. Thanks to everyone who tested the beta!

Apple TV 1.0.1 (tvOS has its own version; submit after tvOS 1.0 is approved, with `tv/release.sh`):

- A Sensors section: doors, windows, garage doors, leaks, smoke and gas, with temperature and humidity. Anything that
  needs attention (a door left open, a leak) comes first, in orange.

## Category

Primary: Lifestyle. Secondary: Utilities.

## Age rating

4+ (no objectionable content).

## App Review notes

Kestrel controls a Home Assistant server that the user runs themselves, so it can't sign in without one. To review the
app without a server, tap "Try the demo house" on the welcome screen that opens first (or open the link
smarthome://demo). The demo house
is made up, lives on the device and shows every screen. Live camera view needs real cameras, so in the demo it shows a
message instead.

Settings › Guest passes › New guest pass shows how a pass is made; making one needs the Kestrel push integration in a
real Home Assistant, so the demo house says so instead.

## In-app purchases (subscription group "Kestrel Pro")

- com.rohanjariwala.kestrel.pro.yearly: Kestrel Pro (Yearly), $19.99, 1 year, intro offer: free for 1 week (new subscribers)
- com.rohanjariwala.kestrel.pro.monthly: Kestrel Pro (Monthly), $2.99, 1 month, intro offer: free for 1 week
- Display name "Kestrel Pro"; description (55): "Guest passes, more homes, faces, energy bill, themes."
- Review screenshot: the paywall (Settings › See Kestrel Pro).

## Privacy ("nutrition label")

Data not collected. Kestrel has no analytics or tracking and sends nothing to the developer. It connects only to the
user's own Home Assistant (and, if the user adds one, the Govee cloud API with the user's own key).

## Links

- Support URL: https://rohanjariwala.web.app/kestrel/
- Marketing URL: https://rohanjariwala.web.app/kestrel/
- Privacy policy URL: needs a page (for example https://rohanjariwala.web.app/kestrel/privacy/)

## Screenshots needed

- iPhone 6.9" (1320 × 2868) and iPad 13" (2064 × 2752), 3 to 10 each, taken from the demo house:
  1. Home with favourites ("Opens instantly")
  2. Devices by room ("Every light, fan and TV")
  3. Cameras ("See who's at the door")
  4. Scene editor ("Scenes without YAML")
  5. iPad wall dashboard, landscape ("Made for the wall")
  6. Widget and Watch ("On your Home Screen and wrist")
