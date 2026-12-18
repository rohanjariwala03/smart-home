#!/bin/sh
# Builds a signed Kestrel APK into dist/ for the GitHub release (people install it directly; there's no Play Store listing).
# Needs JDK 17 and the Android SDK (Homebrew paths below are the defaults), and in .env.local:
#   ANDROID_KEYSTORE=/path/to/kestrel-release.jks  ANDROID_KEYSTORE_PASSWORD=...  ANDROID_KEY_ALIAS=kestrel
# Every APK must be signed with the same keystore, or it won't install over the previous one.
set -e
cd "$(dirname "$0")/.."
set -a; . ./.env.local; set +a
: "${ANDROID_KEYSTORE:?Set ANDROID_KEYSTORE in .env.local}" "${ANDROID_KEYSTORE_PASSWORD:?}" "${ANDROID_KEY_ALIAS:?}"
export JAVA_HOME=${JAVA_HOME:-/opt/homebrew/opt/openjdk@17} ANDROID_HOME=${ANDROID_HOME:-/opt/homebrew/share/android-commandlinetools}
# The version code is minutes since 1970, so every build is newer than the last.
CODE=$(( $(date +%s) / 60 ))
VERSION=$(node -p "require('./app.json').expo.version")

npx expo prebuild -p android --no-install
sed -i '' "s/versionCode [0-9]*/versionCode $CODE/" android/app/build.gradle
# Phones only (no x86 emulators): about half the download.
sed -i '' "s/^reactNativeArchitectures=.*/reactNativeArchitectures=arm64-v8a,armeabi-v7a/" android/gradle.properties
(cd android && ./gradlew assembleRelease --console=plain -q)

mkdir -p dist
TOOLS=$(ls -d "$ANDROID_HOME"/build-tools/* | sort -V | tail -n1)
"$TOOLS/apksigner" sign --ks "$ANDROID_KEYSTORE" --ks-key-alias "$ANDROID_KEY_ALIAS" --ks-pass env:ANDROID_KEYSTORE_PASSWORD \
  --out dist/Kestrel.apk android/app/build/outputs/apk/release/app-release.apk
"$TOOLS/apksigner" verify dist/Kestrel.apk
echo "dist/Kestrel.apk: $VERSION (version code $CODE)"
