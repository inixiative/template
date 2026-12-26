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
  EditorSliceOptions,
  EditorsNamespaces,
  EditorUpdateOptions,
} from '@template/ui/store/types/editors';
import { isEmptyObject, omit } from 'es-toolkit';
import type { StoreApi } from 'zustand';

// Provenance: R-2026-12-26-11 — 5s checkpoint window and 500-version cap set by Aron.
export const DEFAULT_EDITOR_COALESCE_MS = 5_000;
export const DEFAULT_EDITOR_MAX_VERSIONS = 500;

type EditorValueOf<K extends keyof EditorsNamespaces> =
  EditorsNamespaces[K] extends EditorNamespace<infer T> ? T : never;

const appendVersion = <T extends object>(
  versions: readonly T[],
  index: number,
  savedIndex: number | null,
  next: T,
  maxVersions: number,
): { versions: readonly T[]; index: number; savedIndex: number | null } => {
  const truncated = [...versions.slice(0, index + 1), next];
  const keptSavedIndex = savedIndex !== null && savedIndex <= index ? savedIndex : null;
  const overflow = Math.max(0, truncated.length - maxVersions);
  if (overflow === 0) {
    return { versions: truncated, index: truncated.length - 1, savedIndex: keptSavedIndex };
  }
  if (keptSavedIndex !== null && keptSavedIndex < overflow) {
    const pinned = truncated[keptSavedIndex];
    if (pinned !== undefined) {
      const tail = truncated.slice(truncated.length - (maxVersions - 1));
      const trimmed = [pinned, ...tail];
      return { versions: trimmed, index: trimmed.length - 1, savedIndex: 0 };
    }
  }
  const trimmed = truncated.slice(overflow);
  const shiftedSavedIndex = keptSavedIndex !== null ? keptSavedIndex - overflow : null;
  return { versions: trimmed, index: trimmed.length - 1, savedIndex: shiftedSavedIndex };
};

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
  sliceOptions?: EditorSliceOptions,
): EditorNamespace<EditorValueOf<K>> => {
  type T = EditorValueOf<K>;

  const coalesceMs = sliceOptions?.coalesceMs ?? DEFAULT_EDITOR_COALESCE_MS;
  const maxVersions = Math.max(2, sliceOptions?.maxVersions ?? DEFAULT_EDITOR_MAX_VERSIONS);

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

    update: (key: EditorKey, patch: Partial<T>, options?: EditorUpdateOptions<T>) => {
      const serializedKey = editorKey(key);
      const now = options?.now ?? Date.now();
      const existing = records()[serializedKey];

      if (!existing) {
        const baseline = options?.baseline;
        if (!baseline) {
          throw new Error(
            `Editor "${name}": cannot update "${serializedKey}" without options.baseline on first edit`,
          );
        }
        const next = { ...baseline, ...patch };
        if (isEqualValue(next, baseline)) return;
        writeEntry(serializedKey, {
          key,
          versions: [baseline, next],
          index: 1,
          savedIndex: 0,
          baseline,
          versionStartedAt: now,
          isDirty: true,
        });
        return;
      }

      const current = existing.versions[existing.index];
      if (!current) return;
      const next = { ...current, ...patch };
      if (isEqualValue(next, current)) return;

      const atTip = existing.index === existing.versions.length - 1;
      const canCoalesce =
        !options?.commit &&
        atTip &&
        existing.index > 0 &&
        existing.index !== existing.savedIndex &&
        now - existing.versionStartedAt < coalesceMs;

      if (canCoalesce) {
        const previous = existing.versions[existing.index - 1];
        if (previous && isEqualValue(next, previous)) {
          const versions = existing.versions.slice(0, existing.index);
          const index = existing.index - 1;
          writeEntry(serializedKey, {
            ...existing,
            versions,
            index,
            isDirty: !isEqualValue(previous, existing.baseline),
          });
          return;
        }
        const versions = [...existing.versions.slice(0, existing.index), next];
        writeEntry(serializedKey, {
          ...existing,
          versions,
          isDirty: !isEqualValue(next, existing.baseline),
        });
        return;
      }

      const appended = appendVersion(
        existing.versions,
        existing.index,
        existing.savedIndex,
        next,
        maxVersions,
      );
      writeEntry(serializedKey, {
        ...existing,
        ...appended,
        versionStartedAt: now,
        isDirty: !isEqualValue(next, existing.baseline),
      });
    },

    undo: (key: EditorKey) => {
      const serializedKey = editorKey(key);
      const existing = records()[serializedKey];
      if (!existing || existing.index <= 0) return;
      const index = existing.index - 1;
      const target = existing.versions[index];
      if (!target) return;
      writeEntry(serializedKey, {
        ...existing,
        index,
        isDirty: !isEqualValue(target, existing.baseline),
      });
    },

    redo: (key: EditorKey) => {
      const serializedKey = editorKey(key);
      const existing = records()[serializedKey];
      if (!existing || existing.index >= existing.versions.length - 1) return;
      const index = existing.index + 1;
      const target = existing.versions[index];
      if (!target) return;
      writeEntry(serializedKey, {
        ...existing,
        index,
        isDirty: !isEqualValue(target, existing.baseline),
      });
    },

    reset: (key: EditorKey, toIndex?: number) => {
      const serializedKey = editorKey(key);
      const existing = records()[serializedKey];
      if (!existing) return;

      if (toIndex !== undefined) {
        if (!Number.isInteger(toIndex) || toIndex < 0 || toIndex >= existing.versions.length) {
          throw new RangeError(
            `Editor "${name}": reset index ${toIndex} out of range (0..${existing.versions.length - 1})`,
          );
        }
        if (toIndex === existing.index) return;
        const target = existing.versions[toIndex];
        if (!target) return;
        writeEntry(serializedKey, {
          ...existing,
          index: toIndex,
          isDirty: !isEqualValue(target, existing.baseline),
        });
        return;
      }

      if (existing.savedIndex !== null) {
        if (existing.index === existing.savedIndex) return;
        const target = existing.versions[existing.savedIndex];
        if (!target) return;
        writeEntry(serializedKey, {
          ...existing,
          index: existing.savedIndex,
          isDirty: !isEqualValue(target, existing.baseline),
        });
        return;
      }

      const current = existing.versions[existing.index];
      if (current && isEqualValue(current, existing.baseline)) {
        writeEntry(serializedKey, { ...existing, savedIndex: existing.index, isDirty: false });
        return;
      }

      const appended = appendVersion(
        existing.versions,
        existing.index,
        null,
        existing.baseline,
        maxVersions,
      );
      writeEntry(serializedKey, {
        ...existing,
        ...appended,
        savedIndex: appended.index,
        versionStartedAt: Date.now(),
        isDirty: false,
      });
    },

    markSaved: (key: EditorKey, saved: T, submitted?: T, now = Date.now()) => {
      const serializedKey = editorKey(key);
      const existing = records()[serializedKey];
      if (!existing) return;
      const current = existing.versions[existing.index];
      if (!current) return;

      const reconciled = reconcileSaved(saved, current, submitted);
      if (isEqualValue(reconciled, current)) {
        const nextSavedIndex = isEqualValue(current, saved) ? existing.index : null;
        if (existing.savedIndex === nextSavedIndex && isEqualValue(existing.baseline, saved)) {
          return;
        }
        writeEntry(serializedKey, {
          ...existing,
          baseline: saved,
          savedIndex: nextSavedIndex,
          isDirty: !isEqualValue(current, saved),
        });
        return;
      }

      const isDirty = !isEqualValue(reconciled, saved);
      const appended = appendVersion(
        existing.versions,
        existing.index,
        existing.savedIndex,
        reconciled,
        maxVersions,
      );
      writeEntry(serializedKey, {
        ...existing,
        ...appended,
        baseline: saved,
        savedIndex: isDirty ? null : appended.index,
        versionStartedAt: now,
        isDirty,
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
