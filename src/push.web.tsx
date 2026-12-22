import { router } from 'expo-router';
import { useEffect } from 'react';

import { useHA } from '@/ha';

type Alert = { title?: string | null; message: string; url?: string | null; tag?: string | null; targets?: string[] | null };

// Mac app: no push token. Kestrel push 1.2+ also fires each alert as a Home Assistant event, and the app shows it as
// a Mac notification while it's open (the window, or only the menu bar). The window and the menu bar popover are two
// pages, so only the one holding the lock shows them. Home Assistant lets only admins subscribe to this event.
export function Push() {
  const { conn } = useHA();

  useEffect(() => {
    if (!conn || typeof Notification === 'undefined' || !navigator.locks) return;
    const stop = new AbortController();
    navigator.locks
      .request('kestrel-alerts', { signal: stop.signal }, async () => {
        if (Notification.permission === 'default') await Notification.requestPermission();
        const unsub = await conn
          .subscribeEvents<{ data: Alert }>(({ data }) => {
            if (data.targets?.length) return; // sent to named iPhones only
            const shown = new Notification(data.title || 'Kestrel', { body: data.message, tag: data.tag ?? undefined });
            shown.onclick = () => {
              window.focus();
              if (data.url?.startsWith('smarthome://')) router.push(data.url.replace('smarthome://', '/') as never);
            };
          }, 'smarthome_push_alert')
          .catch(() => undefined); // not an admin, or an older Kestrel push: no alerts on the Mac
        await new Promise((done) => stop.signal.addEventListener('abort', done));
        unsub?.();
      })
      .catch(() => {}); // stopped while waiting for the lock
    return () => stop.abort();
  }, [conn]);

  return null;
}
