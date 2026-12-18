import { DateTimePicker, Host } from '@expo/ui/jetpack-compose';

export function TimePicker({ value, onChange }: { title?: string; value: Date; onChange: (d: Date) => void }) {
  return (
    <Host matchContents>
      <DateTimePicker displayedComponents="hourAndMinute" variant="input" initialDate={value.toISOString()} onDateSelected={onChange} />
    </Host>
  );
}
