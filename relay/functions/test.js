// node relay/functions/test.js
const assert = require('node:assert');
const { Buffer } = require('node:buffer');
const crypto = require('node:crypto');

const { check, limited, jwt, PER_TOKEN } = require('./apns');

const token = 'ab'.repeat(32);
const body = { aps: { alert: { body: 'Motion' } } };

assert.deepEqual(check({ token: token.toUpperCase(), body }), { token, json: JSON.stringify(body), type: 'alert', collapse: undefined });
assert.equal(check({ token, body, push_type: 'liveactivity' }).type, 'liveactivity');
assert.equal(check({ token: 'nope', body }).error, 'token');
assert.equal(check({ token: `${token}/../x`, body }).error, 'token'); // nothing but hex reaches the path
assert.equal(check({ token, body, push_type: 'voip' }).error, 'push_type');
assert.equal(check({ token, body: { alert: 'x' } }).error, 'body');
assert.equal(check({ token, body: { aps: { alert: 'x'.repeat(5000) } } }).error, 'body too large');
assert.equal(check({ token, body, collapse: 'x'.repeat(65) }).error, 'collapse');
assert.equal(check(undefined).error, 'token');

const t = 'cd'.repeat(32);
for (let i = 0; i < PER_TOKEN; i++) assert.equal(limited(t, 0), false);
assert.equal(limited(t, 0), true);
assert.equal(limited(t, 60_000), false); // a new minute

const { privateKey, publicKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'P-256' });
const pem = privateKey.export({ type: 'pkcs8', format: 'pem' });
const [head, claims, sig] = jwt('KEY1234567', pem, 1000).split('.');
assert.deepEqual(JSON.parse(Buffer.from(head, 'base64url')), { alg: 'ES256', kid: 'KEY1234567' });
assert.deepEqual(JSON.parse(Buffer.from(claims, 'base64url')), { iss: 'CKK3Z52RSS', iat: 1000 });
const ok = crypto.verify('sha256', Buffer.from(`${head}.${claims}`), { key: publicKey, dsaEncoding: 'ieee-p1363' }, Buffer.from(sig, 'base64url'));
assert.ok(ok, 'ES256 signature verifies');

console.log('relay ok');
