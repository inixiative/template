/**
 * @atlas
 * @kind store
 * @partOf primitive:ui
 * @uses none
 */
import { isEqualValue } from '@inixiative/json-rules';
import { createStore } from 'zustand/vanilla';

type Draft<T> = {
  edits: Partial<T>;
  pending?: Partial<T>;
  failed?: boolean;
};

const differences = <T extends object>(values: Partial<T>, baseline: Partial<T>) => {
  const changes = { ...values };
  for (const key in changes) {
    if (isEqualValue(changes[key], baseline[key])) delete changes[key];
  }
  return changes;
};

export const makeEditorDrafts = <T extends object>() => {
  const store = createStore<ReadonlyMap<string, Draft<T>>>(() => new Map());
  const entry = (id: string) => store.getState().get(id);

  const replace = (id: string, next?: Draft<T>) => {
    const entries = new Map(store.getState());
    if (next && (next.pending || Object.keys(next.edits).length)) entries.set(id, next);
    else entries.delete(id);
    store.setState(entries, true);
  };

  const change = (id: string, saved: T, patch: Partial<T>) => {
    const current = entry(id);
    const edits = { ...current?.edits, ...patch };
    const pending = current?.pending;
    replace(id, { edits: pending ? edits : differences(edits, saved), pending });
  };

  const clear = (id: string) => {
    if (!entry(id)?.pending) replace(id);
  };

  const submit = async (id: string, saved: T, write: (changes: Partial<T>) => Promise<T>) => {
    const current = entry(id);
    if (!current || current.pending) return;
    const pending = current.edits;
    replace(id, { edits: pending, pending });
    let result: T;
    try {
      result = await write(pending);
    } catch {
      const latest = entry(id);
      if (latest?.pending !== pending) return;
      replace(id, { edits: differences(latest.edits, saved), failed: true });
      return;
    }
    const latest = entry(id);
    if (latest?.pending !== pending) return;
    const later = differences(latest.edits, pending);
    replace(id, { edits: differences(later, result) });
  };

  const reset = () => store.setState(new Map(), true);
  return { store, change, clear, submit, reset };
};
