/**
 * @atlas
 * @kind constructor
 * @constructs editorSlice
 * @partOf primitive:ui
 * @uses none
 */
import { isEqualValue } from '@inixiative/json-rules';
import { type EditorKey, editorKey } from '@template/ui/store/editors/editorKey';
import type { AppStore } from '@template/ui/store/types';
import type {
  EditorEntry,
  EditorNamespace,
  EditorsNamespaces,
  EditorUpdateOptions,
} from '@template/ui/store/types/editors';
import { isEmptyObject, omit } from 'es-toolkit';
import type { StoreApi } from 'zustand';

type EditorValueOf<K extends keyof EditorsNamespaces> =
  EditorsNamespaces[K] extends EditorNamespace<infer T> ? T : never;

const nextPastForUpdate = <T extends object>(
  existing: EditorEntry<T>,
  next: T,
  replace: boolean,
): readonly T[] => {
  if (!replace || existing.past.length === 0 || existing.future.length > 0) {
    return [...existing.past, existing.present];
  }
  const topOfPast = existing.past[existing.past.length - 1];
  if (topOfPast && isEqualValue(next, topOfPast)) return existing.past.slice(0, -1);
  return existing.past;
};

const applyTransition = <T extends object>(
  existing: EditorEntry<T>,
  next: T,
  baseline: T,
  replace = false,
): EditorEntry<T> => ({
  ...existing,
  baseline,
  past: nextPastForUpdate(existing, next, replace),
  present: next,
  future: [],
  isDirty: !isEqualValue(next, baseline),
});

const reconcileSaved = <T extends object>(saved: T, current: T, submitted?: T): T => {
  if (!submitted || isEqualValue(current, submitted)) return saved;
  let reconciled: Record<string, unknown> = { ...(saved as Record<string, unknown>) };
  for (const field of new Set([...Object.keys(current), ...Object.keys(submitted)])) {
    const currentValue = (current as Record<string, unknown>)[field];
    const submittedValue = (submitted as Record<string, unknown>)[field];
    if (isEqualValue(currentValue, submittedValue)) continue;
    if (Object.hasOwn(current, field)) {
      reconciled[field] = currentValue;
    } else {
      reconciled = omit(reconciled, [field]);
    }
  }
  return reconciled as T;
};

export const makeEditorSlice = <K extends keyof EditorsNamespaces>(
  name: K,
  set: StoreApi<AppStore>['setState'],
  get: StoreApi<AppStore>['getState'],
): EditorNamespace<EditorValueOf<K>> => {
  type T = EditorValueOf<K>;

  const records = (): Readonly<Record<string, EditorEntry<T>>> =>
    get().editors[name].records as Readonly<Record<string, EditorEntry<T>>>;

  const writeRecords = (nextRecords: Readonly<Record<string, EditorEntry<T>>>) =>
    set((state) => ({
      editors: {
        ...state.editors,
        [name]: {
          ...state.editors[name],
          records: nextRecords,
        },
      },
    }));

  const writeEntry = (serializedKey: string, entry: EditorEntry<T>) =>
    writeRecords({ ...records(), [serializedKey]: entry });

  return {
    records: {},

    open: (key: EditorKey, initial: T) => {
      const serializedKey = editorKey(key);
      const existing = records()[serializedKey];
      if (!existing) {
        writeEntry(serializedKey, {
          key,
          baseline: initial,
          past: [],
          present: initial,
          future: [],
          isDirty: false,
        });
        return;
      }
      if (isEqualValue(existing.baseline, initial)) return;
      if (!existing.isDirty) {
        writeEntry(serializedKey, applyTransition(existing, initial, initial));
        return;
      }
      writeEntry(serializedKey, {
        ...existing,
        baseline: initial,
        isDirty: !isEqualValue(existing.present, initial),
      });
    },

    update: (key: EditorKey, patch: Partial<T>, options?: EditorUpdateOptions) => {
      const serializedKey = editorKey(key);
      const existing = records()[serializedKey];
      if (!existing) {
        throw new Error(`Editor "${name}": cannot update "${serializedKey}" before calling open()`);
      }
      const next = { ...existing.present, ...patch };
      if (isEqualValue(next, existing.present)) return;
      writeEntry(
        serializedKey,
        applyTransition(existing, next, existing.baseline, Boolean(options?.replace)),
      );
    },

    undo: (key: EditorKey) => {
      const serializedKey = editorKey(key);
      const existing = records()[serializedKey];
      if (!existing || existing.past.length === 0) return;
      const previous = existing.past[existing.past.length - 1];
      if (!previous) return;
      writeEntry(serializedKey, {
        ...existing,
        past: existing.past.slice(0, -1),
        present: previous,
        future: [existing.present, ...existing.future],
        isDirty: !isEqualValue(previous, existing.baseline),
      });
    },

    redo: (key: EditorKey) => {
      const serializedKey = editorKey(key);
      const existing = records()[serializedKey];
      if (!existing || existing.future.length === 0) return;
      const [next, ...rest] = existing.future;
      if (!next) return;
      writeEntry(serializedKey, {
        ...existing,
        past: [...existing.past, existing.present],
        present: next,
        future: rest,
        isDirty: !isEqualValue(next, existing.baseline),
      });
    },

    reset: (key: EditorKey) => {
      const serializedKey = editorKey(key);
      const existing = records()[serializedKey];
      if (!existing || isEqualValue(existing.present, existing.baseline)) return;
      writeEntry(serializedKey, applyTransition(existing, existing.baseline, existing.baseline));
    },

    markSaved: (key: EditorKey, saved: T, submitted?: T) => {
      const serializedKey = editorKey(key);
      const existing = records()[serializedKey];
      if (!existing) return;
      const present = reconcileSaved(saved, existing.present, submitted);
      if (!isEqualValue(present, existing.present)) {
        writeEntry(serializedKey, applyTransition(existing, present, saved));
        return;
      }
      if (isEqualValue(existing.baseline, saved)) return;
      writeEntry(serializedKey, {
        ...existing,
        baseline: saved,
        isDirty: !isEqualValue(present, saved),
      });
    },

    remove: (key: EditorKey) => {
      const serializedKey = editorKey(key);
      const current = records();
      if (!(serializedKey in current)) return;
      writeRecords(omit(current, [serializedKey]));
    },

    clear: () => {
      if (isEmptyObject(records())) return;
      writeRecords({});
    },
  };
};
