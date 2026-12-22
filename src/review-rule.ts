// When to ask for a rating (src/review.ts). Pure, so scripts/review.check.mjs can run it with Node.

export type Seen = { days: number; last: string; done: number; asked?: string };
export const READY = { days: 3, done: 15 };

/** Whether this moment should ask, and the counts to keep. Pure, so it can be checked on its own. */
export function next(seen: Seen, ok: boolean, today: string, version: string, failedBefore: boolean) {
  if (!ok) return { seen, ask: false };
  const counted = { ...seen, done: seen.done + 1, days: seen.last === today ? seen.days : seen.days + 1, last: today };
  const ask = !failedBefore && counted.days >= READY.days && counted.done >= READY.done && counted.asked !== version;
  return { seen: ask ? { ...counted, asked: version } : counted, ask };
}
