#!/bin/sh
# Builds Kestrel for Windows (mac/dist/Kestrel-Setup-<version>.exe), from a Mac: the same Electron shell and web build
# as the Mac app. It isn't code-signed (that needs a Windows signing certificate), so Windows SmartScreen asks once:
# More info › Run anyway. Pro is a Gumroad license key, as in the website Mac build (src/pro.tsx).
# Bump "version" in package.json first, then publish it as a GitHub release tagged windows-<version> (not marked
# latest): the app's update check (main.cjs) and the website's download button use the newest windows-* release.
set -e
cd "$(dirname "$0")"
set -a; . ../.env.local; set +a
./build-web.sh
# signExecutable=false: no signing certificate; electron-builder still sets the .exe's icon and details.
npx electron-builder --win nsis --x64 \
  -c.appId="$BUNDLE_ID.windows" -c.win.icon=icon.png -c.win.signExecutable=false \
  -c.nsis.artifactName='Kestrel-Setup-${version}.exe' -c.nsis.shortcutName=Kestrel
ls -l dist/Kestrel-Setup-*.exe
