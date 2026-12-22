// Run: node scripts/due.check.mjs
import assert from 'node:assert/strict';

import { dueLabel } from '../src/due.ts';

const now = new Date(2026, 11, 22, 10, 0); // Tue Dec 22 2026, 10 AM local
const date = (offset) => {
  const d = new Date(2026, 11, 22 + offset);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

assert.deepEqual(dueLabel(date(0), now), { text: 'Today', late: false, soon: true }, 'a date due today is not late');
assert.deepEqual(dueLabel(date(1), now), { text: 'Tomorrow', late: false, soon: false });
assert.deepEqual(dueLabel(date(-1), now), { text: 'Yesterday', late: true, soon: false });
assert.equal(dueLabel(date(3), now).text, new Date(2026, 11, 25).toLocaleDateString([], { weekday: 'short' }));
assert.equal(dueLabel(date(10), now).text, new Date(2027, 0, 1).toLocaleDateString([], { month: 'short', day: 'numeric' }), 'crosses the year');

const at = (h, m = 0) => new Date(2026, 11, 22, h, m).toISOString();
assert.equal(dueLabel(at(8), now).late, true, 'a time earlier today is late');
assert.equal(dueLabel(at(17), now).late, false);
assert.match(dueLabel(at(17), now).text, /^Today (5\s[Pp]\.?[Mm]\.?|17:00)$/, 'whole hours drop ":00" (12-hour clocks only)');
assert.match(dueLabel(at(17, 30), now).text, /^Today (5:30\s[Pp]\.?[Mm]\.?|17:30)$/);
console.log('due labels ok');
