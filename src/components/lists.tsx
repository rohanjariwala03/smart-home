import * as Haptics from 'expo-haptics';
import type { HassEntity } from 'home-assistant-js-websocket';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import Animated, {
  FadeIn,
  FadeOut,
  interpolateColor,
  LinearTransition,
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import { showActionSheet } from '@/components/action-sheet';
import { Chip } from '@/components/chip';
import { Modal } from '@/components/modal';
import { Card } from '@/components/screen';
import { SymbolView } from '@/components/symbol';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { FavouriteButton } from '@/favourites';
import { name, unavailable, useHA } from '@/ha';
import { useTheme } from '@/hooks/use-theme';
import { dueLabel } from '@/due';
import { can, listsOf, useTodoActions, useTodoItems, type TodoItem } from '@/todo';

// To-do lists, Apple Reminders style: tick the circle and the item stays put for a moment, struck through, so a
// wrong tick can be undone with a second tap; then it moves to Completed. Return adds the item and keeps the
// keyboard up for the next one.

const SETTLE = 800; // ms a ticked item waits before Home Assistant is told
const ON_CARD = 5; // items a Home card shows before "more"
const RED = '#FF453A';

/** Ticks that wait SETTLE ms (a second tap undoes them), then go to Home Assistant. Leaving sends them at once. */
function useTicks(items: TodoItem[] | undefined, setDone: (uid: string, done: boolean) => Promise<boolean>) {
  const [pending, setPending] = useState<Record<string, boolean>>({});
  const timers = useRef(new Map<string, { done: boolean; timer: ReturnType<typeof setTimeout> }>());
  const send = useRef(setDone);
  useEffect(() => {
    send.current = setDone;
  });
  const drop = (uid: string) =>
    setPending((p) => {
      const { [uid]: _, ...rest } = p;
      return rest;
    });

  // Pending until Home Assistant's list shows it, so the item doesn't flick back for a moment.
  useEffect(() => {
    setPending((p) => {
      const settled = Object.keys(p).filter((uid) => {
        if (timers.current.has(uid)) return false;
        const item = items?.find((i) => i.uid === uid);
        return !item || (item.status === 'completed') === p[uid];
      });
      if (!settled.length) return p;
      const next = { ...p };
      for (const uid of settled) delete next[uid];
      return next;
    });
  }, [items]);

  useEffect(() => {
    const waiting = timers.current;
    return () => {
      for (const [uid, { done, timer }] of waiting) {
        clearTimeout(timer);
        void send.current(uid, done);
      }
    };
  }, []);

  const toggle = (item: TodoItem) => {
    const waiting = timers.current.get(item.uid);
    if (waiting) {
      clearTimeout(waiting.timer);
      timers.current.delete(item.uid);
      drop(item.uid);
      Haptics.selectionAsync();
      return;
    }
    const done = item.status !== 'completed';
    if (done) Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    else Haptics.selectionAsync();
    setPending((p) => ({ ...p, [item.uid]: done }));
    const timer = setTimeout(() => {
      timers.current.delete(item.uid);
      void send.current(item.uid, done).then((ok) => !ok && drop(item.uid));
    }, SETTLE);
    timers.current.set(item.uid, { done, timer });
  };
  return { isDone: (item: TodoItem) => pending[item.uid] ?? item.status === 'completed', toggle };
}

/** The round tick box: fills in Kestrel's colour with a little pop. */
function Tick({ done }: { done: boolean }) {
  const theme = useTheme();
  const progress = useSharedValue(done ? 1 : 0);
  const pop = useSharedValue(1);
  const first = useRef(true);
  useEffect(() => {
    progress.set(withTiming(done ? 1 : 0, { duration: 160 }));
    if (done && !first.current) pop.set(withSequence(withTiming(1.25, { duration: 110 }), withSpring(1, { damping: 9 })));
    first.current = false;
  }, [done, progress, pop]);
  const ring = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(progress.value, [0, 1], ['rgba(0,0,0,0)', theme.tint]),
    borderColor: interpolateColor(progress.value, [0, 1], [theme.textSecondary, theme.tint]),
    transform: [{ scale: pop.value }],
  }));
  const mark = useAnimatedStyle(() => ({ opacity: progress.value, transform: [{ scale: 0.4 + progress.value * 0.6 }] }));
  return (
    <Animated.View style={[styles.tick, ring]}>
      <Animated.View style={mark}>
        <SymbolView name="checkmark" size={13} weight="bold" tintColor={theme.backgroundElement} />
      </Animated.View>
    </Animated.View>
  );
}

function Due({ due }: { due: string }) {
  const theme = useTheme();
  const { text, late, soon } = dueLabel(due);
  return (
    <ThemedText type="small" style={[styles.due, { color: late ? RED : soon ? theme.tint : theme.textSecondary }]}>
      {text}
    </ThemedText>
  );
}

function Row({ entity, item, done, onTick, editing, onEdit, onEndEdit, last }: {
  entity: HassEntity;
  item: TodoItem;
  done: boolean;
  onTick: () => void;
  editing?: boolean;
  onEdit?: () => void;
  onEndEdit?: () => void;
  last?: boolean;
}) {
  const theme = useTheme();
  const { rename, remove } = useTodoActions(entity);
  const [draft, setDraft] = useState(item.summary);
  const editable = can(entity, 'update');
  const removable = can(entity, 'remove');

  const ended = useRef(false); // Return, then the blur that follows: one rename
  useEffect(() => {
    if (editing) ended.current = false;
  }, [editing]);
  const finish = () => {
    if (ended.current) return;
    ended.current = true;
    const text = draft.trim();
    onEndEdit?.();
    if (!text) void (removable ? remove(item.uid) : setDraft(item.summary));
    else if (text !== item.summary) void rename(item.uid, text);
  };
  const actions: [string, () => void][] = [];
  if (editable && onEdit) actions.push(['Edit', onEdit]);
  if (removable) actions.push(['Delete', () => void remove(item.uid)]);
  const menu = () => {
    if (!actions.length) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    showActionSheet(item.summary, actions.map(([label]) => label), (i) => actions[i][1]());
  };
  const due = item.due ? dueLabel(item.due).text : undefined;

  return (
    <Animated.View
      entering={FadeIn.duration(200)}
      exiting={FadeOut.duration(180)}
      layout={LinearTransition.duration(220)}
      style={[styles.row, !last && { borderBottomColor: theme.backgroundSelected, borderBottomWidth: StyleSheet.hairlineWidth }]}>
      <Pressable
        disabled={!editable}
        onPress={onTick}
        hitSlop={12}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: done, disabled: !editable }}
        accessibilityLabel={[item.summary, due && `due ${due}`].filter(Boolean).join(', ')}
        accessibilityActions={actions.map(([label]) => ({ name: label, label }))}
        onAccessibilityAction={(e) => actions.find(([label]) => label === e.nativeEvent.actionName)?.[1]()}>
        <Tick done={done} />
      </Pressable>
      {editing ? (
        <TextInput
          autoFocus
          value={draft}
          onChangeText={setDraft}
          onSubmitEditing={finish}
          onBlur={finish}
          returnKeyType="done"
          style={[styles.input, styles.flex, { color: theme.text }]}
        />
      ) : (
        <Pressable style={styles.flex} onPress={editable ? (onEdit ?? onTick) : undefined} onLongPress={menu} accessibilityElementsHidden>
          <ThemedText numberOfLines={2} style={done && [styles.struck, { color: theme.textSecondary }]}>
            {item.summary}
          </ThemedText>
          {!!item.description && (
            <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
              {item.description}
            </ThemedText>
          )}
        </Pressable>
      )}
      {item.due && !done && !editing && <Due due={item.due} />}
    </Animated.View>
  );
}

/** "Add an item": Return adds it and keeps the keyboard up for the next one; Return on an empty line puts it away. */
function AddField({ entity }: { entity: HassEntity }) {
  const theme = useTheme();
  const { add } = useTodoActions(entity);
  const [text, setText] = useState('');
  const input = useRef<TextInput>(null);
  const submit = () => {
    const t = text.trim();
    if (!t) return input.current?.blur();
    setText('');
    Haptics.selectionAsync();
    void add(t);
    input.current?.focus(); // ready for the next one (the Mac app's field lets go on Return)
  };
  return (
    <View style={styles.addRow}>
      <SymbolView name="plus.circle.fill" size={24} tintColor={theme.tint} />
      <TextInput
        ref={input}
        value={text}
        onChangeText={setText}
        placeholder="Add an item"
        placeholderTextColor={theme.textSecondary}
        returnKeyType="done"
        submitBehavior="submit"
        onSubmitEditing={submit}
        accessibilityLabel={`Add to ${name(entity)}`}
        style={[styles.input, styles.flex, { color: theme.text }]}
      />
    </View>
  );
}

const left = (entity: HassEntity, items?: TodoItem[]) =>
  items ? items.filter((i) => i.status === 'needs_action').length : Number(entity.state) || 0;
const leftText = (n: number) => (n ? `${n} to do` : 'All done');

function Header({ entity, items, onPress }: { entity: HassEntity; items?: TodoItem[]; onPress: () => void }) {
  const theme = useTheme();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityHint="Opens the whole list" style={({ pressed }) => [styles.header, pressed && styles.pressed]}>
      <View style={[styles.badge, { backgroundColor: `${theme.tint}2E` }]}>
        <SymbolView name="checklist" size={15} tintColor={theme.tint} />
      </View>
      <ThemedText type="smallBold" style={styles.flex} numberOfLines={1}>
        {name(entity)}
      </ThemedText>
      <ThemedText type="small" themeColor="textSecondary">
        {leftText(left(entity, items))}
      </ThemedText>
      <SymbolView name="chevron.right" size={12} tintColor={theme.textSecondary} />
    </Pressable>
  );
}

function Empty({ text }: { text: string }) {
  const theme = useTheme();
  return (
    <Animated.View entering={FadeIn.duration(250)} style={styles.empty}>
      <SymbolView name="checkmark.circle.fill" size={20} tintColor={theme.tint} />
      <ThemedText type="small" themeColor="textSecondary">
        {text}
      </ThemedText>
    </Animated.View>
  );
}

/** A list pinned to Home: the first few things to do, tick them off or add one without opening anything. */
export function ListCard({ entity }: { entity: HassEntity }) {
  const items = useTodoItems(entity);
  const { setDone } = useTodoActions(entity);
  const { isDone, toggle } = useTicks(items, setDone);
  const [open, setOpen] = useState(false);
  const todo = items?.filter((i) => i.status === 'needs_action') ?? [];
  const shown = todo.slice(0, ON_CARD);

  return (
    <Card dim={unavailable(entity)}>
      <Header entity={entity} items={items} onPress={() => setOpen(true)} />
      {!items ? (
        <ActivityIndicator style={styles.loading} />
      ) : !todo.length ? (
        <Empty text="Nothing left to do" />
      ) : (
        <View>
          {shown.map((item, i) => (
            <Row key={item.uid} entity={entity} item={item} done={isDone(item)} onTick={() => toggle(item)} last={i === shown.length - 1} />
          ))}
        </View>
      )}
      {todo.length > ON_CARD && (
        <Pressable onPress={() => setOpen(true)} accessibilityRole="button" hitSlop={8}>
          <ThemedText type="linkPrimary">{todo.length - ON_CARD} more</ThemedText>
        </Pressable>
      )}
      {can(entity, 'add') && !unavailable(entity) && <AddField entity={entity} />}
      {open && <ListSheet entityId={entity.entity_id} onClose={() => setOpen(false)} />}
    </Card>
  );
}

/** One list, whole: to do, then Completed (folded away, with Clear). */
function ListBody({ entity }: { entity: HassEntity }) {
  const theme = useTheme();
  const items = useTodoItems(entity);
  const { setDone, clearDone } = useTodoActions(entity);
  const { isDone, toggle } = useTicks(items, setDone);
  const [editing, setEditing] = useState<string>();
  const [showDone, setShowDone] = useState(false);
  const todo = items?.filter((i) => i.status === 'needs_action') ?? [];
  const done = items?.filter((i) => i.status === 'completed') ?? [];
  const row = (item: TodoItem, i: number, all: TodoItem[]) => (
    <Row
      key={item.uid}
      entity={entity}
      item={item}
      done={isDone(item)}
      onTick={() => toggle(item)}
      editing={editing === item.uid}
      onEdit={() => setEditing(item.uid)}
      onEndEdit={() => setEditing(undefined)}
      last={i === all.length - 1}
    />
  );
  const clear = () =>
    Alert.alert(`Clear ${done.length} completed item${done.length === 1 ? '' : 's'}?`, `They're removed from ${name(entity)} in Home Assistant too.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Clear', style: 'destructive', onPress: () => void clearDone() },
    ]);

  return (
    <>
      <Card dim={unavailable(entity)}>
        {can(entity, 'add') && !unavailable(entity) && <AddField entity={entity} />}
        {!items ? <ActivityIndicator style={styles.loading} /> : !todo.length ? <Empty text="Nothing left to do" /> : <View>{todo.map(row)}</View>}
      </Card>
      {done.length > 0 && (
        <>
          <View style={styles.doneHeader}>
            <Pressable
              onPress={() => setShowDone((s) => !s)}
              accessibilityRole="button"
              accessibilityState={{ expanded: showDone }}
              hitSlop={8}
              style={[styles.flex, styles.doneTitle]}>
              <ThemedText type="smallBold" themeColor="textSecondary">
                Completed · {done.length}
              </ThemedText>
              <SymbolView name={showDone ? 'chevron.down' : 'chevron.right'} size={11} tintColor={theme.textSecondary} />
            </Pressable>
            {can(entity, 'remove') && (
              <Pressable onPress={clear} accessibilityRole="button" hitSlop={8}>
                <ThemedText type="linkPrimary">Clear</ThemedText>
              </Pressable>
            )}
          </View>
          {showDone && (
            <Animated.View entering={FadeIn.duration(200)}>
              <Card>
                <View>{done.map(row)}</View>
              </Card>
            </Animated.View>
          )}
        </>
      )}
      {!can(entity, 'update') && (
        <ThemedText type="small" themeColor="textSecondary">
          This list is read-only in Home Assistant.
        </ThemedText>
      )}
    </>
  );
}

/** Every list, one at a time; chips switch between them. */
export function ListSheet({ entityId, onClose }: { entityId: string; onClose: () => void }) {
  const { entities } = useHA();
  const lists = listsOf(entities);
  const [id, setId] = useState(entityId);
  const entity = entities[id] ?? lists[0];
  if (!entity) return null;
  return (
    <Modal visible animationType="slide" presentationStyle="pageSheet" supportedOrientations={['portrait', 'landscape']} onRequestClose={onClose}>
      <ThemedView style={styles.flex}>
        <ScrollView contentContainerStyle={styles.sheet} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
          <View style={styles.sheetHeader}>
            <ThemedText type="subtitle" numberOfLines={1} style={styles.flex}>
              {name(entity)}
            </ThemedText>
            <FavouriteButton entityId={entity.entity_id} />
            <Pressable onPress={onClose} accessibilityRole="button" hitSlop={12}>
              <ThemedText type="linkPrimary">Done</ThemedText>
            </Pressable>
          </View>
          {lists.length > 1 && (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
              {lists.map((l) => (
                <Chip
                  key={l.entity_id}
                  icon="checklist"
                  label={`${name(l)}${Number(l.state) ? ` · ${l.state}` : ''}`}
                  selected={l.entity_id === entity.entity_id}
                  onPress={() => setId(l.entity_id)}
                />
              ))}
            </ScrollView>
          )}
          {/* A new body per list, so ticks still waiting go to the list they were made on. */}
          <ListBody key={entity.entity_id} entity={entity} />
        </ScrollView>
      </ThemedView>
    </Modal>
  );
}

/** Devices tab: every list, with what's left on each. */
export function ListsCard() {
  const { entities } = useHA();
  const theme = useTheme();
  const lists = listsOf(entities);
  const [open, setOpen] = useState<string>();
  if (!lists.length) return null;
  return (
    <Card>
      <ThemedText type="smallBold">Lists</ThemedText>
      <View>
        {lists.map((l, i) => (
          <Pressable
            key={l.entity_id}
            onPress={() => setOpen(l.entity_id)}
            accessibilityRole="button"
            accessibilityLabel={`${name(l)}, ${leftText(left(l))}`}
            style={({ pressed }) => [
              styles.listRow,
              i < lists.length - 1 && { borderBottomColor: theme.backgroundSelected, borderBottomWidth: StyleSheet.hairlineWidth },
              pressed && styles.pressed,
            ]}>
            <View style={[styles.badge, { backgroundColor: `${theme.tint}2E` }]}>
              <SymbolView name="checklist" size={15} tintColor={theme.tint} />
            </View>
            <ThemedText style={styles.flex} numberOfLines={1}>
              {name(l)}
            </ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              {unavailable(l) ? 'Unavailable' : leftText(left(l))}
            </ThemedText>
            <SymbolView name="chevron.right" size={12} tintColor={theme.textSecondary} />
          </Pressable>
        ))}
      </View>
      {open && <ListSheet entityId={open} onClose={() => setOpen(undefined)} />}
    </Card>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  badge: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 46, paddingVertical: 6 },
  tick: { width: 24, height: 24, borderRadius: 12, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  struck: { textDecorationLine: 'line-through' },
  due: { fontWeight: '600', fontVariant: ['tabular-nums'] },
  input: { fontSize: 17, paddingVertical: 8 },
  addRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  empty: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 6 },
  loading: { paddingVertical: Spacing.three },
  sheet: { padding: Spacing.three, gap: Spacing.three, paddingBottom: Spacing.six },
  sheetHeader: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  chips: { gap: Spacing.two },
  doneHeader: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: Spacing.one },
  doneTitle: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  listRow: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48 },
  pressed: { opacity: 0.6 },
});
