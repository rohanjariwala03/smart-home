import Constants from 'expo-constants';
import { Platform, Settings } from 'react-native';

import { next, type Seen } from '@/review-rule';
import { store } from '../modules/store';

// Asks for an App Store rating at a good moment: just after something worked, once Kestrel has been used on 3
// different days with 15 commands that went through, never after a failed one this session, and once per version.
// iOS still decides whether its sheet shows (at most 3 times in 365 days). Nothing leaves the phone.

const KEY = 'KestrelReview';

let failed = false;
let waiting: ReturnType<typeof setTimeout> | undefined;

/** Called with every command's result (not in the demo house). */
export function noteResult(ok: boolean) {
  if (Platform.OS !== 'ios' || !store?.requestReview) return;
  let seen: Seen = { days: 0, last: '', done: 0 };
  try {
    seen = { ...seen, ...JSON.parse(String(Settings.get(KEY) ?? '{}')) };
  } catch {}
  const result = next(seen, ok, new Date().toDateString(), Constants.expoConfig?.version ?? '', failed);
  if (!ok) failed = true;
  Settings.set({ [KEY]: JSON.stringify(result.seen) });
  if (!result.ask) return;
  // A beat after the light comes on, not over the tap itself.
  clearTimeout(waiting);
  waiting = setTimeout(() => void store?.requestReview?.().catch(() => {}), 1500);
}
