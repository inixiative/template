/**
 * @atlas
 * @kind constructor
 * @constructs editorSlice
 * @partOf primitive:ui
 * @uses none
 */
import { isEqualValue } from '@inixiative/json-rules';
import {
  appendEditorVersion,
  isStaleCleanEntry,
  reconcileSavedDraft,
} from '@template/ui/store/editors/editorHistory';
import { EDITOR_DRAFT, type EditorKey } from '@template/ui/store/editors/editorKey';
import {
  forbiddenSecretFieldsFor,
  makeEditorKeySerializer,
  validateNoSecretFields,
} from '@template/ui/store/editors/editorValidators';
import {
  defaultDraftOf,
  type EDITOR_REGISTRY,
  type EditorDraftOf,
  type EditorName,
  type EditorPartyOf,
  type EditorRequiresParty,
} from '@template/ui/store/editors/registry';
import type { AppStore } from '@template/ui/store/types';
import type {
  EditorEntry,
  EditorNamespace,
  EditorSliceOptions,
  EditorUpdateOptions,
} from '@template/ui/store/types/editors';
import { isEmptyObject, omit } from 'es-toolkit';
import type { StoreApi } from 'zustand';

// Provenance: R-2026-12-26-11 — 5s checkpoint window and 500-version cap set by Aron.
export const DEFAULT_EDITOR_COALESCE_MS = 5_000;
export const DEFAULT_EDITOR_MAX_VERSIONS = 500;

export const makeEditorSlice = <K extends EditorName>(
  name: K,
  definition: (typeof EDITOR_REGISTRY)[K],
  set: StoreApi<AppStore>['setState'],
  get: StoreApi<AppStore>['getState'],
  sliceOptions?: EditorSliceOptions,
): EditorNamespace<EditorDraftOf<K>, EditorPartyOf<K>, EditorRequiresParty<K>> => {
  type T = EditorDraftOf<K>;
  type P = EditorPartyOf<K>;
  type R = EditorRequiresParty<K>;
  type Key = EditorKey<P, R>;

  const coalesceMs =
    sliceOptions?.coalesceMs ?? definition.coalesceMs ?? DEFAULT_EDITOR_COALESCE_MS;
  const maxVersions = Math.max(
    2,
    sliceOptions?.maxVersions ?? definition.maxVersions ?? DEFAULT_EDITOR_MAX_VERSIONS,
  );
  const forbiddenSecrets = forbiddenSecretFieldsFor(definition.model, [
    ...(definition.secretFields ?? []),
    ...(sliceOptions?.secretFields ?? []),
  ]);
  const defaultDraft = defaultDraftOf(definition) as T | undefined;
  if (defaultDraft !== undefined) {
    validateNoSecretFields(name, defaultDraft, forbiddenSecrets);
  }
  const serializeKey = makeEditorKeySerializer<P, R>(name, definition.model);

  const records = (): Readonly<Record<string, EditorEntry<T, P, R>>> =>
    get().editors[name].records as Readonly<Record<string, EditorEntry<T, P, R>>>;

  const writeRecords = (nextRecords: Readonly<Record<string, EditorEntry<T, P, R>>>) =>
    set((state) => ({
      editors: {
        ...state.editors,
        [name]: {
          ...state.editors[name],
          records: nextRecords,
        },
      },
    }));

  const writeEntry = (serializedKey: string, entry: EditorEntry<T, P, R>) =>
    writeRecords({ ...records(), [serializedKey]: entry });

  return {
    records: {},

    update: (key: Key, patch: Partial<T>, options?: EditorUpdateOptions<T>) => {
      validateNoSecretFields(name, patch, forbiddenSecrets);
      if (options?.baseline !== undefined) {
        validateNoSecretFields(name, options.baseline, forbiddenSecrets);
      }

      const serializedKey = serializeKey(key);
      const now = options?.now ?? Date.now();
      const existing = records()[serializedKey];

      const isStaleClean = isStaleCleanEntry(existing, options?.baseline);

      if (!existing || isStaleClean) {
        const baseline = options?.baseline ?? (key.id === EDITOR_DRAFT ? defaultDraft : undefined);
        if (!baseline) {
          throw new Error(
            `Editor "${name}": cannot update "${serializedKey}" without options.baseline on first edit`,
          );
        }
        const next = { ...baseline, ...patch };
        if (isEqualValue(next, baseline)) {
          if (isStaleClean) writeRecords(omit(records(), [serializedKey]));
          return;
        }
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

      const appended = appendEditorVersion(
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

    undo: (key: Key) => {
      const serializedKey = serializeKey(key);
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

    redo: (key: Key) => {
      const serializedKey = serializeKey(key);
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

    reset: (key: Key, toIndex?: number) => {
      const serializedKey = serializeKey(key);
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

      const appended = appendEditorVersion(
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

    markSaved: (key: Key, saved: T, submitted?: T, now = Date.now()) => {
      validateNoSecretFields(name, saved, forbiddenSecrets);
      if (submitted !== undefined) {
        validateNoSecretFields(name, submitted, forbiddenSecrets);
      }

      const serializedKey = serializeKey(key);
      const existing = records()[serializedKey];
      if (!existing) return;
      const current = existing.versions[existing.index];
      if (!current) return;

      const reconciled = reconcileSavedDraft(saved, current, submitted);
      const nextStaleBaseline = isEqualValue(existing.baseline, saved)
        ? undefined
        : existing.baseline;
      const staleBaseline = existing.staleBaseline ?? nextStaleBaseline;
      if (isEqualValue(reconciled, current)) {
        const nextSavedIndex = isEqualValue(current, saved) ? existing.index : null;
        if (existing.savedIndex === nextSavedIndex && isEqualValue(existing.baseline, saved)) {
          return;
        }
        writeEntry(serializedKey, {
          ...existing,
          baseline: saved,
          staleBaseline,
          savedIndex: nextSavedIndex,
          isDirty: !isEqualValue(current, saved),
        });
        return;
      }

      const isDirty = !isEqualValue(reconciled, saved);
      const appended = appendEditorVersion(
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
        staleBaseline,
        savedIndex: isDirty ? null : appended.index,
        versionStartedAt: now,
        isDirty,
      });
    },

    syncBaseline: (key: Key, baseline: T) => {
      validateNoSecretFields(name, baseline, forbiddenSecrets);
      const serializedKey = serializeKey(key);
      const existing = records()[serializedKey];
      if (!existing) return;
      if (isEqualValue(baseline, existing.baseline)) {
        if (existing.staleBaseline !== undefined) {
          writeEntry(serializedKey, omit(existing, ['staleBaseline']));
        }
        return;
      }
      if (!isStaleCleanEntry(existing, baseline)) return;
      writeRecords(omit(records(), [serializedKey]));
    },

    remove: (key: Key) => {
      const serializedKey = serializeKey(key);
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
