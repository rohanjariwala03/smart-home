#!/bin/sh
# Builds Kestrel for Mac for the Mac App Store (dist/mas-universal/Kestrel.pkg) and uploads it to App Store Connect.
# Needs, in the login keychain: "Apple Distribution" and "3rd Party Mac Developer Installer" (Mac Installer
# Distribution) certificates; mac/embedded.provisionprofile, a Mac App Store profile for $BUNDLE_ID.mac; and
# APPLE_TEAM_ID and BUNDLE_ID in ../.env.local. Pass --no-upload to stop after making the .pkg.
set -e
cd "$(dirname "$0")"
set -a; . ../.env.local; set +a
APP_ID="$BUNDLE_ID.mac"
BUILD=$(date +%Y%m%d%H%M)

# Electron in the App Sandbox: the renderer helpers inherit the sandbox; the app talks to Home Assistant (network
# client) and Electron needs its team-prefixed application group.
cat > entitlements.mas.plist <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>com.apple.security.app-sandbox</key><true/>
  <key>com.apple.security.network.client</key><true/>
  <key>com.apple.security.application-groups</key><array><string>$APPLE_TEAM_ID.$APP_ID</string></array>
</dict></plist>
PLIST
cat > entitlements.mas.inherit.plist <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>com.apple.security.app-sandbox</key><true/>
  <key>com.apple.security.inherit</key><true/>
</dict></plist>
PLIST

./build-web.sh
npx electron-builder --mac mas --universal \
  -c.appId="$APP_ID" -c.buildVersion="$BUILD" \
  -c.mas.entitlements=entitlements.mas.plist -c.mas.entitlementsInherit=entitlements.mas.inherit.plist \
  -c.mas.provisioningProfile=embedded.provisionprofile -c.mas.hardenedRuntime=false

PKG=$(ls dist/mas-universal/*.pkg)
[ "$1" = "--no-upload" ] && { echo "$PKG"; exit 0; }
# Same Apple ID sign-in as Xcode uses; or set APP_STORE_API_KEY / APP_STORE_API_ISSUER for an API key.
xcrun altool --upload-app -t macos -f "$PKG" ${APP_STORE_API_KEY:+--apiKey "$APP_STORE_API_KEY" --apiIssuer "$APP_STORE_API_ISSUER"}
echo "Uploaded. It shows in App Store Connect › Kestrel for Mac › TestFlight after processing."
