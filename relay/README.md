# Kestrel push relay

Apple only delivers alerts for Kestrel that are signed with Kestrel's push key, and that key can't be handed out. This Cloud Function holds it: the `smarthome_push` integration (in "Kestrel relay" mode) posts each alert here, and the relay passes it to Apple and returns Apple's answer.

- Only Kestrel's topic (`com.rohanjariwala.kestrel`), only Apple's production service (App Store and TestFlight builds).
- Stores nothing and logs no alert content.
- At most 30 alerts a minute per phone, and 3 instances, which caps the bill.

## Deploy

One-time setup, in a Firebase project on the Blaze plan:

```sh
cd relay/functions && npm install && cd ..
npx firebase-tools functions:secrets:set APNS_KEY --project kestrel-6cc42   # paste the whole .p8 file
npx firebase-tools deploy --only functions --project kestrel-6cc42          # asks for APNS_KEY_ID once
```

`custom_components/smarthome_push/const.py` in github.com/rohanjariwala03/ha-kestrel-push has the function's address (`RELAY_URL`).

Test: `node functions/test.js`.
