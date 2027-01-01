#!/bin/sh
# Exports the online demo: a web build that only shows the demo house, served at /kestrel/demo/ on the website.
# Output goes to dist-demo; copy it into the website's build/web/kestrel/demo and deploy the website.
set -e
cd "$(dirname "$0")/.."
set -a; . ./.env.local; set +a
rm -rf dist-demo
CI=1 EXPO_PUBLIC_DEMO_SITE=1 EXPO_BASE_URL=/kestrel/demo npx expo export -p web --output-dir dist-demo
# Website hosting skips node_modules folders, and browsers that once got a page in place of a font keep it for an
# hour: serve bundled assets from assets/nm instead.
mv dist-demo/assets/node_modules dist-demo/assets/nm
grep -rl '/assets/node_modules/' dist-demo/_expo | xargs sed -i '' 's#/assets/node_modules/#/assets/nm/#g'
# The website's anonymous visit counter (Portfolio-Rohan web/kestrel/demo-count.js); the app itself counts nothing.
sed -i '' 's#</head>#<script src="/kestrel/demo-count.js" defer></script></head>#' dist-demo/index.html
