// Run: node scripts/pick-address.check.mjs
import assert from 'node:assert/strict';

import { pickAddress } from '../src/pick-address.ts';

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const net = (plan) => {
  const made = [];
  const open = async (url) => {
    const p = plan[url];
    await wait(p.ms);
    if (p.fail !== undefined) throw p.fail;
    const c = { url, closed: false, close: () => void (c.closed = true) };
    made.push(c);
    return c;
  };
  return { open, made };
};
const AUTH = 2;
const fatal = (e) => e === AUTH;

// At home: home answers fast, away is closed.
{
  const n = net({ home: { ms: 10 }, away: { ms: 50 } });
  const [c, url] = await pickAddress(n.open, 'home', 'away', fatal, 100);
  assert.equal(url, 'home');
  await wait(200);
  assert.equal(n.made.find((x) => x.url === 'away')?.closed, true);
  assert.equal(c.closed, false);
}
// Away: home hangs, away is used after the grace period; home closed if it answers late.
{
  const n = net({ home: { ms: 400 }, away: { ms: 10 } });
  const t = Date.now();
  const [, url] = await pickAddress(n.open, 'home', 'away', fatal, 100);
  assert.equal(url, 'away');
  assert.ok(Date.now() - t < 300);
  await wait(500);
  assert.equal(n.made.find((x) => x.url === 'home')?.closed, true);
}
// Home refuses fast: away is used without waiting.
{
  const n = net({ home: { ms: 5, fail: 1 }, away: { ms: 20 } });
  assert.equal((await pickAddress(n.open, 'home', 'away', fatal, 1000))[1], 'away');
}
// Wrong token: fails, even though away would connect.
{
  const n = net({ home: { ms: 5, fail: AUTH }, away: { ms: 20 } });
  await assert.rejects(pickAddress(n.open, 'home', 'away', fatal, 100), (e) => e === AUTH);
}
// Both down: fails.
{
  const n = net({ home: { ms: 5, fail: 1 }, away: { ms: 10, fail: 1 } });
  await assert.rejects(pickAddress(n.open, 'home', 'away', fatal, 100));
}
// No away address: home only.
{
  const n = net({ home: { ms: 5 } });
  assert.equal((await pickAddress(n.open, 'home', undefined, fatal))[1], 'home');
}
// Wrong token at home: the away connection that answers later is closed, not left running.
{
  const n = net({ home: { ms: 5, fail: AUTH }, away: { ms: 30 } });
  await assert.rejects(pickAddress(n.open, 'home', 'away', fatal, 10));
  await wait(100);
  assert.equal(n.made.find((x) => x.url === 'away')?.closed, true);
}
// Away down and home hanging (away from home, remote down): fails after 4 × grace, not the OS timeout.
{
  const n = net({ home: { ms: 2000 }, away: { ms: 5, fail: 1 } });
  const t = Date.now();
  await assert.rejects(pickAddress(n.open, 'home', 'away', fatal, 50));
  assert.ok(Date.now() - t < 500);
}
console.log('pick-address: ok');
