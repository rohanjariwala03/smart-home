import type { HassEntity } from 'home-assistant-js-websocket';
import { useRef, useState } from 'react';
import { Alert, Pressable, StyleSheet, Switch, View } from 'react-native';

import { leftOpenId, removeAutomation, setLeftOpenAlert, useAutomation, useAutomationConfig, useNotifyServices } from '@/automations';
import { AlertsSetup } from '@/components/alerts-setup';
import { Chip } from '@/components/chip';
import { guarded } from '@/components/device-tile';
import { Card } from '@/components/screen';
import { ThemedText } from '@/components/themed-text';
import { TimePicker } from '@/components/time-picker';
import { Spacing } from '@/constants/theme';
import { name, useHA } from '@/ha';
import {
  addSchedule,
  DAYS,
  deleteSchedule,
  describe,
  duration,
  useSchedules,
  type Day,
  type Schedule,
  type When,
} from '@/schedules';

const AUTO_OFF = [5, 15, 30, 60, 120];

// Things a schedule can do, per domain. Lights/switches: on/off; vacuums and mowers: start/dock; Blink: arm/disarm.
const actionsFor = (domain: string): [string, string][] =>
  domain === 'vacuum'
    ? [['vacuum.start', 'Start cleaning'], ['vacuum.return_to_base', 'Dock']]
    : domain === 'lawn_mower'
    ? [['lawn_mower.start_mowing', 'Start mowing'], ['lawn_mower.dock', 'Dock']]
    : domain === 'alarm_control_panel'
      ? [['alarm_control_panel.alarm_arm_away', 'Arm'], ['alarm_control_panel.alarm_disarm', 'Disarm']]
      : domain === 'cover'
        ? [['cover.open_cover', 'Open'], ['cover.close_cover', 'Close']]
        : domain === 'valve'
          ? [['valve.open_valve', 'Open'], ['valve.close_valve', 'Close']]
        : domain === 'lock'
          ? [['lock.lock', 'Lock'], ['lock.unlock', 'Unlock']]
          : [[`${domain}.turn_on`, 'On'], [`${domain}.turn_off`, 'Off']];

// "Auto-off" for a switch; a garage door closes itself and a lock locks itself the same way.
const AUTO: Record<string, { title: string; service: string; hint: string }> = {
  cover: { title: 'Auto-close', service: 'cover.close_cover', hint: 'Closes by itself this long after it’s opened, however it was opened.' },
  lock: { title: 'Auto-lock', service: 'lock.lock', hint: 'Locks by itself this long after it’s unlocked, however it was unlocked.' },
  valve: { title: 'Auto-close', service: 'valve.close_valve', hint: 'Closes by itself this long after it’s opened, however it was opened.' },
};

export function ScheduleCard({ entity }: { entity: HassEntity }) {
  const { creds, call } = useHA();
  const { schedules, error: loadError } = useSchedules(entity.entity_id);
  const [error, setError] = useState<string>();
  const [adding, setAdding] = useState(false);
  const domain = entity.entity_id.split('.')[0];
  const coded = domain === 'lock' && !!entity.attributes.code_format;
  const autoOff = schedules.find((s) => 'onFor' in s.when);
  const timed = schedules.filter((s) => s !== autoOff);

  const run = (p: Promise<unknown>) => {
    setError(undefined);
    return p.catch((e) => setError(e?.message ?? String(e)));
  };
  const add = (s: Schedule) => creds && run(addSchedule(creds, s, `${name(entity)}: ${describe(s).title}`));
  const remove = (id: string) => creds && run(deleteSchedule(creds, id));

  const setAutoOff = async (min?: number) => {
    if (autoOff) await remove(autoOff.id);
    if (min) add({ target: entity.entity_id, service: AUTO[domain]?.service ?? `${domain}.turn_off`, when: { onFor: min }, days: [] });
  };

  return (
    <Card>
      <ThemedText type="smallBold">Schedules</ThemedText>
      {timed.map((s) => {
        const d = describe(s);
        return (
          <View key={s.id} style={styles.row}>
            <View style={styles.flex}>
              <ThemedText>{d.title}</ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                {d.days}
              </ThemedText>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Delete ${d.title}`}
              hitSlop={8}
              onPress={() =>
                Alert.alert('Delete schedule?', `${d.title}, ${d.days}`, [
                  { text: 'Cancel', style: 'cancel' },
                  { text: 'Delete', style: 'destructive', onPress: () => remove(s.id) },
                ])
              }>
              <ThemedText type="small" themeColor="textSecondary">
                Delete
              </ThemedText>
            </Pressable>
            <Switch
              accessibilityLabel={`${d.title} enabled`}
              value={s.enabled}
              onValueChange={(on) => void call('automation', on ? 'turn_on' : 'turn_off', { entity_id: s.automation })}
            />
          </View>
        );
      })}

      {coded ? (
        // An automation would need the code saved in it, in plain text in Home Assistant: not done.
        <ThemedText type="small" themeColor="textSecondary">
          This lock needs a code, so schedules and auto-lock can&apos;t lock or unlock it.
        </ThemedText>
      ) : adding ? (
        <NewSchedule
          actions={actionsFor(domain)}
          onCancel={() => setAdding(false)}
          onSave={(s) => {
            setAdding(false);
            add({ ...s, target: entity.entity_id });
          }}
        />
      ) : (
        <View style={styles.row}>
          <Chip icon="plus" label="Add schedule" disabled={!creds} onPress={() => setAdding(true)} />
        </View>
      )}

      {!coded && domain !== 'vacuum' && domain !== 'lawn_mower' && domain !== 'alarm_control_panel' && (domain !== 'cover' || guarded(entity)) && (
        <>
          <ThemedText type="smallBold">{AUTO[domain]?.title ?? 'Auto-off'}</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            {AUTO[domain]?.hint ?? 'Turns off by itself this long after it’s switched on, however it was switched on.'}
          </ThemedText>
          <View style={styles.wrap}>
            <Chip label="Never" selected={!autoOff} onPress={() => setAutoOff()} />
            {AUTO_OFF.map((m) => (
              <Chip
                key={m}
                label={duration(m)}
                selected={!!autoOff && 'onFor' in autoOff.when && autoOff.when.onFor === m}
                onPress={() => setAutoOff(m)}
              />
            ))}
          </View>
        </>
      )}

      {guarded(entity) && <LeftOpen entity={entity} />}

      {(error ?? loadError) && (
        <ThemedText type="small" style={styles.error}>
          {error ?? loadError}
        </ThemedText>
      )}
    </Card>
  );
}

function NewSchedule({ actions, onSave, onCancel }: {
  actions: [string, string][];
  onSave: (s: Omit<Schedule, 'target'>) => void;
  onCancel: () => void;
}) {
  const [service, setService] = useState(actions[0][0]);
  const [kind, setKind] = useState<'time' | 'sunrise' | 'sunset'>('time');
  const [time, setTime] = useState(() => new Date(2000, 0, 1, 7, 0));
  const [days, setDays] = useState<Day[]>([...DAYS]);
  const pad = (n: number) => String(n).padStart(2, '0');
  const when: When = kind === 'time' ? { at: `${pad(time.getHours())}:${pad(time.getMinutes())}:00` } : { sun: kind };

  return (
    <View style={styles.form}>
      <View style={styles.wrap}>
        {actions.map(([s, label]) => (
          <Chip key={s} label={label} selected={service === s} onPress={() => setService(s)} />
        ))}
      </View>
      <View style={styles.wrap}>
        <Chip icon="clock" label="Time" selected={kind === 'time'} onPress={() => setKind('time')} />
        <Chip icon="sunrise" label="Sunrise" selected={kind === 'sunrise'} onPress={() => setKind('sunrise')} />
        <Chip icon="sunset" label="Sunset" selected={kind === 'sunset'} onPress={() => setKind('sunset')} />
      </View>
      {kind === 'time' && (
        <TimePicker title="Time" value={time} onChange={setTime} />
      )}
      <View style={styles.wrap}>
        {DAYS.map((d) => (
          <Chip
            key={d}
            label={d[0].toUpperCase() + d.slice(1, 2)}
            selected={days.includes(d)}
            onPress={() => setDays(days.includes(d) ? days.filter((x) => x !== d) : DAYS.filter((x) => x === d || days.includes(x)))}
          />
        ))}
      </View>
      <View style={styles.row}>
        <Chip label="Cancel" onPress={onCancel} />
        <View style={styles.flex} />
        <Chip icon="checkmark" label="Save" selected disabled={!days.length} onPress={() => onSave({ service, when, days })} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  form: { gap: Spacing.three, paddingVertical: Spacing.two },
  error: { color: '#E5484D' },
});

const LEFT_OPEN = [5, 10, 30, 60];

/** A push when a garage door, gate or door stays open (a lock unlocked) this long. Needs a way to reach the phone. */
function LeftOpen({ entity }: { entity: HassEntity }) {
  const { creds } = useHA();
  const id = leftOpenId(entity.entity_id);
  const auto = useAutomation(id);
  const config = useAutomationConfig<{ actions?: { action?: string; wait_template?: string }[] }>(id);
  // Keep the phone it already alerts when changing the time (as the health alerts do).
  const found = useNotifyServices()[0];
  const notify = config?.actions?.find((a) => a.action?.startsWith('notify.'))?.action ?? found;
  const wait = config?.actions?.find((a) => a.wait_template)?.wait_template;
  const minutes = auto && wait ? Number(/minutes=(\d+)/.exec(wait)?.[1]) : undefined;
  const [failed, setFailed] = useState<string>();
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const lock = entity.entity_id.startsWith('lock.');
  // One after another, so a quick "5 min" then "Off" can't land in the other order.
  const set = (m?: number) => {
    if (!creds) return;
    setFailed(undefined);
    queue.current = queue.current.then(() =>
      (m && notify ? setLeftOpenAlert(creds, notify, entity.entity_id, name(entity), m) : removeAutomation(creds, id)).catch((e) =>
        setFailed(e?.message ?? String(e)),
      ),
    );
  };
  return (
    <>
      <ThemedText type="smallBold">{lock ? 'Left unlocked' : 'Left open'}</ThemedText>
      {notify ? (
        <ThemedText type="small" themeColor="textSecondary">
          Sends this phone an alert when it’s been {lock ? 'unlocked' : 'open'} this long.
        </ThemedText>
      ) : (
        <AlertsSetup />
      )}
      {(notify || auto) && (
        <View style={styles.wrap}>
          <Chip label="Off" selected={!auto} onPress={() => set()} />
          {notify && LEFT_OPEN.map((m) => <Chip key={m} label={duration(m)} selected={!!auto && minutes === m} onPress={() => set(m)} />)}
        </View>
      )}
      {failed && <ThemedText type="small" style={styles.error}>{failed}</ThemedText>}
    </>
  );
}
