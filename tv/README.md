# Kestrel for Apple TV

A SwiftUI tvOS app: clock and greeting, weather, inside temperature, today's calendar events, camera pictures (select one for full screen), scenes, and lights, fans, switches, blinds, locks and garage doors. It talks to Home Assistant over its REST API.

Locks and garage doors only lock and close from the TV. Unlocking and opening stay on the phone. A cover that doesn't say it's a blind counts as a door, and a switch named like a garage, gate or door opener can't be pressed from the TV.

## Run it

Open `tv/KestrelTV.xcodeproj` in Xcode, pick an Apple TV or a tvOS simulator, and Run. Under Signing & Capabilities, set your team and change the bundle identifier to your own (the one in the project is taken).

## Connect

The TV finds Home Assistant on the network, or you type the address. For the token, on the iPhone go to Kestrel › Settings › Apple TV › Copy a token for Apple TV. Then select the token field on the TV and paste with the keyboard that appears on the iPhone.
