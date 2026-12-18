import { DatePicker, Host } from '@expo/ui/swift-ui';

/** Hour-and-minute picker. Android has its own in time-picker.android.tsx. */
export function TimePicker({ title, value, onChange }: { title?: string; value: Date; onChange: (d: Date) => void }) {
  return (
    <Host matchContents>
      <DatePicker title={title} displayedComponents={['hourAndMinute']} selection={value} onDateChange={onChange} />
    </Host>
  );
}
