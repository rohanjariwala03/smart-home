import { createElement } from 'react';

const pad = (n: number) => String(n).padStart(2, '0');

/** Mac app: the browser's own time field. */
export function TimePicker({ value, onChange }: { title?: string; value: Date; onChange: (d: Date) => void }) {
  return createElement('input', {
    type: 'time',
    value: `${pad(value.getHours())}:${pad(value.getMinutes())}`,
    style: { alignSelf: 'flex-start', width: 140, fontFamily: 'system-ui, sans-serif', fontSize: 16, padding: 6, borderRadius: 8 },
    onChange: (e: { target: { value: string } }) => {
      const [h, m] = e.target.value.split(':').map(Number);
      if (Number.isNaN(h)) return;
      const d = new Date(value);
      d.setHours(h, m, 0, 0);
      onChange(d);
    },
  });
}
