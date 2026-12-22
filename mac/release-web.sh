#!/bin/sh
# Builds Kestrel for Mac for the website (mac/dist/Kestrel-<version>.dmg): signed with Developer ID and notarized,
# so it opens without Gatekeeper warnings. Pro in this build is a Gumroad license key (src/pro.tsx).
# Needs, once: a "Developer ID Application" certificate in the login keychain, and notarytool's sign-in saved with
#   xcrun notarytool store-credentials kestrel-notary
# Bump "version" in package.json first. Then publish it as a GitHub release tagged mac-<version>: the app's update
# check (main.cjs) and the website's download button use the newest mac-* release.
set -e
cd "$(dirname "$0")"
set -a; . ../.env.local; set +a
security find-identity -v -p codesigning | grep -q "Developer ID Application" ||
  { echo "No Developer ID Application certificate in the keychain." >&2; exit 1; }
VERSION=$(node -p "require('./package.json').version")
DMG="dist/Kestrel-$VERSION.dmg"

./build-web.sh
# A different app id from the App Store build, so the two never get mixed up when both are on one Mac.
npx electron-builder --mac dmg --universal \
  -c.appId="$BUNDLE_ID.mac.web" -c.mac.hardenedRuntime=true -c.mac.notarize=false \
  -c.dmg.artifactName='Kestrel-${version}.dmg'

xcrun notarytool submit "$DMG" --keychain-profile kestrel-notary --wait
xcrun stapler staple "$DMG"
echo "$DMG"
