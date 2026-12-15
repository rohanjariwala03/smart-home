#!/bin/sh
# Archives Kestrel for iPhone, iPad and Apple Watch and uploads it to App Store Connect.
# Needs Xcode signed in to the Apple account (Xcode › Settings › Accounts) and APPLE_TEAM_ID and BUNDLE_ID in .env.local.
# Pass --no-upload to stop after making the .ipa in ios/release.
set -e
cd "$(dirname "$0")/.."
TEAM=${APPLE_TEAM_ID:-$(sed -n 's/^\(export \)\{0,1\}APPLE_TEAM_ID=//p' .env.local 2>/dev/null | tr -d "\"'\r" | head -n1)}
[ -n "$TEAM" ] || { echo "Set APPLE_TEAM_ID (or add it to .env.local)"; exit 1; }
DEST=upload; [ "$1" = "--no-upload" ] && DEST=export
# The build number is the time, so every upload is newer than the last.
BUILD=$(date +%Y%m%d%H%M)

npx expo prebuild -p ios
plutil -replace CFBundleVersion -string "$BUILD" ios/Kestrel/Info.plist
rm -rf ios/release
xcodebuild archive -workspace ios/Kestrel.xcworkspace -scheme Kestrel -configuration Release -destination 'generic/platform=iOS' \
  -archivePath ios/release/Kestrel.xcarchive DEVELOPMENT_TEAM="$TEAM" CURRENT_PROJECT_VERSION="$BUILD" \
  -allowProvisioningUpdates -quiet

cat > ios/release/export.plist <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>method</key><string>app-store-connect</string>
  <key>destination</key><string>$DEST</string>
  <key>teamID</key><string>$TEAM</string>
</dict></plist>
PLIST
xcodebuild -exportArchive -archivePath ios/release/Kestrel.xcarchive -exportOptionsPlist ios/release/export.plist \
  -exportPath ios/release -allowProvisioningUpdates -quiet
[ "$DEST" = upload ] && echo "Uploaded. It shows in App Store Connect › Kestrel › TestFlight after processing (about 15 minutes)." || ls ios/release/*.ipa
