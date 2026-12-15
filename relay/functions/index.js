const { onRequest } = require('firebase-functions/v2/https');
const { defineSecret, defineString } = require('firebase-functions/params');

const { check, limited, send } = require('./apns');

const KEY = defineSecret('APNS_KEY'); // the .p8 file's contents
const KEY_ID = defineString('APNS_KEY_ID');

// POST {token, body, push_type?, collapse?} → {status, reason}: Apple's answer, for the integration to act on.
exports.push = onRequest({ secrets: [KEY], maxInstances: 3, concurrency: 80, memory: '256MiB' }, async (req, res) => {
  if (req.method !== 'POST') return void res.status(405).json({ reason: 'POST only' });
  const msg = check(req.body);
  if (msg.error) return void res.status(400).json({ reason: `Bad ${msg.error}` });
  if (limited(msg.token)) return void res.status(429).json({ reason: 'TooManyRequests' });
  try {
    const { status, reason } = await send(msg, KEY_ID.value(), KEY.value());
    res.status(status || 502).json({ reason });
  } catch (err) {
    res.status(502).json({ reason: `Apple unreachable: ${err.code ?? err.message}` });
  }
});
