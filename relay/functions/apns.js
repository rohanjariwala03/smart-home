// Kestrel push relay: Home Assistant posts {token, body, push_type, collapse}; this signs with Kestrel's
// push key and passes it to Apple. Only Kestrel's topic, only Apple's production service (App Store and
// TestFlight builds), nothing stored. Node's own http2 and crypto: no other dependencies.

const { Buffer } = require('node:buffer');
const crypto = require('node:crypto');
const http2 = require('node:http2');

const TEAM_ID = 'CKK3Z52RSS';
const TOPIC = 'com.rohanjariwala.kestrel';
const APPLE = 'https://api.push.apple.com';
const TOKEN = /^[0-9a-f]{32,400}$/; // device and Live Activity tokens, as the integration checks them
const MAX_BODY = 4096; // Apple's limit for alerts and Live Activities
const TYPES = ['alert', 'liveactivity'];
const PER_TOKEN = 30; // sends a minute to one phone: a busy camera stays under it, a spammer doesn't
const JWT_SECONDS = 45 * 60; // Apple wants a provider token between 20 and 60 minutes old

/** The request checked: {token, body, type, collapse}, or {error}. */
function check(req) {
  const { token, body, push_type: type = 'alert', collapse } = req ?? {};
  if (typeof token !== 'string' || !TOKEN.test(token.toLowerCase())) return { error: 'token' };
  if (!TYPES.includes(type)) return { error: 'push_type' };
  if (!body || typeof body !== 'object' || typeof body.aps !== 'object') return { error: 'body' };
  const json = JSON.stringify(body);
  if (Buffer.byteLength(json) > MAX_BODY) return { error: 'body too large' };
  if (collapse !== undefined && (typeof collapse !== 'string' || collapse.length > 64)) return { error: 'collapse' };
  return { token: token.toLowerCase(), json, type, collapse };
}

// ponytail: per instance and in memory, so the real cap is PER_TOKEN × instances; a store if that's abused.
const recent = new Map(); // token -> {minute, count}
function limited(token, now = Date.now()) {
  const minute = Math.floor(now / 60_000);
  const seen = recent.get(token);
  if (!seen || seen.minute !== minute) {
    if (recent.size > 10_000) recent.clear();
    recent.set(token, { minute, count: 1 });
    return false;
  }
  return ++seen.count > PER_TOKEN;
}

const b64 = (x) => Buffer.from(x).toString('base64url');
function jwt(keyId, key, now = Math.floor(Date.now() / 1000)) {
  const head = `${b64(JSON.stringify({ alg: 'ES256', kid: keyId }))}.${b64(JSON.stringify({ iss: TEAM_ID, iat: now }))}`;
  const sig = crypto.sign('sha256', Buffer.from(head), { key, dsaEncoding: 'ieee-p1363' });
  return `${head}.${b64(sig)}`;
}

let cached = { token: '', at: 0 };
function providerToken(keyId, key) {
  const now = Math.floor(Date.now() / 1000);
  if (now - cached.at > JWT_SECONDS) cached = { token: jwt(keyId, key, now), at: now };
  return cached.token;
}

let session;
function apple() {
  if (!session || session.closed || session.destroyed) {
    session = http2.connect(APPLE);
    session.on('error', () => session.destroy());
    session.on('goaway', () => session.close());
    session.unref();
  }
  return session;
}

/** {status, reason} from Apple; 200 means accepted. */
function send({ token, json, type, collapse }, keyId, key) {
  return new Promise((resolve, reject) => {
    const headers = {
      ':method': 'POST',
      ':path': `/3/device/${token}`,
      authorization: `bearer ${providerToken(keyId, key)}`,
      'apns-topic': type === 'liveactivity' ? `${TOPIC}.push-type.liveactivity` : TOPIC,
      'apns-push-type': type,
      'apns-priority': '10',
      ...(collapse ? { 'apns-collapse-id': collapse } : {}),
    };
    const stream = apple().request(headers);
    let status = 0;
    let data = '';
    stream.setTimeout(15_000, () => stream.close(http2.constants.NGHTTP2_CANCEL));
    stream.on('response', (h) => (status = h[':status']));
    stream.on('data', (c) => (data += c));
    stream.on('end', () => {
      let reason = '';
      try {
        reason = data ? JSON.parse(data).reason ?? '' : '';
      } catch {}
      resolve({ status, reason });
    });
    stream.on('error', reject);
    stream.end(json);
  });
}

module.exports = { check, limited, jwt, send, PER_TOKEN };
