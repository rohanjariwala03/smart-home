import type { HassEntities, HassEntity } from 'home-assistant-js-websocket';
import { useEffect, useState } from 'react';

import { byDomain, useHA } from '@/ha';

// Home Assistant's to-do lists (Shopping List, Local To-do, Todoist, Grocy, Google Tasks, …): todo.* entities whose
// state is how many items are left. The items themselves come from the todo/item/subscribe websocket message, which
// sends the whole list again on every change (also changes made in Home Assistant or another phone).

export type TodoItem = {
  uid: string;
  summary: string;
  status: 'needs_action' | 'completed';
  due?: string | null; // "2026-12-24", or a time: "2026-12-24T17:00:00-05:00"
  description?: string | null;
};

// TodoListEntityFeature
export const CAN = { add: 1, remove: 2, update: 4 } as const;
export const can = (e: HassEntity, what: keyof typeof CAN) => ((e.attributes.supported_features ?? 0) & CAN[what]) > 0;

export const listsOf = (entities: HassEntities) => byDomain(entities, 'todo');

/** A list's items, kept up to date. The demo house keeps its items on the entity itself. */
export function useTodoItems(entity: HassEntity): TodoItem[] | undefined {
  const { conn } = useHA();
  const [items, setItems] = useState<TodoItem[]>();
  const id = entity.entity_id;
  useEffect(() => {
    if (!conn) return;
    let live = true;
    let stop: (() => Promise<void>) | undefined;
    conn
      .subscribeMessage<{ items: TodoItem[] }>((m) => live && setItems(m.items), { type: 'todo/item/subscribe', entity_id: id })
      .then(
        (unsub) => (live ? (stop = unsub) : void unsub()),
        () =>
          // A list that can't be followed: read it once.
          conn
            .sendMessagePromise<{ items: TodoItem[] }>({ type: 'todo/item/list', entity_id: id })
            .then((r) => live && setItems(r.items), () => live && setItems([])),
      );
    return () => {
      live = false;
      void stop?.().catch(() => {});
    };
  }, [conn, id]);
  return (entity.attributes.items as TodoItem[] | undefined) ?? items;
}

/** The services the lists use, for one list. */
export function useTodoActions(entity: HassEntity) {
  const { call } = useHA();
  const entity_id = entity.entity_id;
  return {
    add: (summary: string) => call('todo', 'add_item', { entity_id, item: summary }),
    setDone: (uid: string, done: boolean) => call('todo', 'update_item', { entity_id, item: uid, status: done ? 'completed' : 'needs_action' }),
    rename: (uid: string, summary: string) => call('todo', 'update_item', { entity_id, item: uid, rename: summary }),
    remove: (uid: string) => call('todo', 'remove_item', { entity_id, item: uid }),
    clearDone: () => call('todo', 'remove_completed_items', { entity_id }),
  };
}
