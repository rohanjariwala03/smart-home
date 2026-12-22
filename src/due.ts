// A to-do item's due date, short (src/components/lists.tsx). Pure: scripts/due.check.mjs runs it with Node.

/** "Today", "Tomorrow 5 PM", "Fri", "Jan 3"; `late` once it's past. */
export function dueLabel(due: string, now = new Date()) {
  const timed = due.length > 10;
  const when = timed ? new Date(due) : new Date(`${due}T00:00:00`); // a date alone is local midnight
  const day = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const days = Math.round((day(when) - day(now)) / 86_400_000);
  const name =
    days === 0 ? 'Today'
    : days === 1 ? 'Tomorrow'
    : days === -1 ? 'Yesterday'
    : days > 1 && days < 7 ? when.toLocaleDateString([], { weekday: 'short' })
    : when.toLocaleDateString([], { month: 'short', day: 'numeric' });
  // "5 PM" rather than "5:00 PM"; a 24-hour "17:00" stays as it is.
  const time = timed ? ` ${when.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }).replace(/:00(?=\s?[AaPp])/, '')}` : '';
  return { text: name + time, late: timed ? when < now : days < 0, soon: days === 0 };
}
