// Run: node scripts/review.check.mjs
import assert from 'node:assert/strict';

import { next } from '../src/review-rule.ts';

let seen = { days: 0, last: '', done: 0 };
const run = (n, day, opts = {}) => {
  let asked = 0;
  for (let i = 0; i < n; i++) {
    const r = next(seen, opts.ok ?? true, day, opts.version ?? '1.1.0', opts.failed ?? false);
    seen = r.seen;
    asked += r.ask ? 1 : 0;
  }
  return asked;
};

assert.equal(run(20, 'Mon'), 0, 'one day of use is not enough');
assert.equal(run(1, 'Tue'), 0, 'two days are not enough');
assert.equal(run(1, 'Wed', { failed: true }), 0, 'never after a failure this session');
assert.equal(seen.days, 3);
assert.equal(run(5, 'Wed'), 1, 'asks once on the third day');
assert.equal(run(20, 'Thu'), 0, 'not again for the same version');
assert.equal(run(1, 'Fri', { ok: false }), 0, 'a failure never asks');
assert.equal(seen.done, 47, 'failures are not counted');
assert.equal(run(1, 'Sat', { version: '1.2.0' }), 1, 'a new version may ask again');
console.log('review rule ok');
