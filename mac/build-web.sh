#!/bin/sh
# Exports the Expo app for web into mac/web, which the Electron shell serves. Run from anywhere.
set -e
cd "$(dirname "$0")/.."
set -a; . ./.env.local; set +a
rm -rf mac/web
CI=1 npx expo export -p web --output-dir mac/web
