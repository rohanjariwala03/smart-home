#!/bin/sh
# Archives Kestrel for Apple TV and uploads it to App Store Connect.
# Needs Xcode signed in to the Apple account (Xcode › Settings › Accounts) and APPLE_TEAM_ID in the environment or ../.env.local.
# Pass --no-upload to stop after making the .ipa in tv/build.
set -e
cd "$(dirname "$0")"
TEAM=${APPLE_TEAM_ID:-$(sed -n 's/^\(export \)\{0,1\}APPLE_TEAM_ID=//p' ../.env.local 2>/dev/null | tr -d "\"'\r" | head -n1)}
[ -n "$TEAM" ] || { echo "Set APPLE_TEAM_ID (or add it to .env.local)"; exit 1; }
DEST=upload; [ "$1" = "--no-upload" ] && DEST=export

rm -rf build
# The build number is the time, so every upload is newer than the last.
# The archive is unsigned: signing it would need an Apple TV registered to the team. The export signs it for the App Store.
xcodebuild archive -project KestrelTV.xcodeproj -scheme KestrelTV -destination 'generic/platform=tvOS' \
  -archivePath build/KestrelTV.xcarchive DEVELOPMENT_TEAM="$TEAM" CURRENT_PROJECT_VERSION="$(date +%Y%m%d%H%M)" CODE_SIGNING_ALLOWED=NO \
  -allowProvisioningUpdates -quiet

cat > build/export.plist <<EOF
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>method</key><string>app-store-connect</string>
  <key>destination</key><string>$DEST</string>
  <key>teamID</key><string>$TEAM</string>
</dict></plist>
EOF
xcodebuild -exportArchive -archivePath build/KestrelTV.xcarchive -exportOptionsPlist build/export.plist \
  -exportPath build -allowProvisioningUpdates -quiet
[ "$DEST" = upload ] && echo "Uploaded. It shows in App Store Connect › Kestrel › TestFlight after processing (about 15 minutes)." || ls build/*.ipa
