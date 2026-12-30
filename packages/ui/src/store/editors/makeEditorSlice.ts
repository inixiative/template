/**
 * @atlas
 * @kind constructor
 * @constructs editorSlice
 * @partOf primitive:ui
 * @uses none
 */
import { isEqualValue } from '@inixiative/json-rules';
import { encryptedKeyNamesForModel } from '@template/db/lib/encryption/registry';
import {
  PolymorphismRegistry,
  polymorphicPartiesOf,
} from '@template/db/registries/falsePolymorphism';
import { sensitiveFieldsOf } from '@template/db/registries/sensitiveFields';
import { EDITOR_DRAFT, type EditorKey, editorKey } from '@template/ui/store/editors/editorKey';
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

const forbiddenSecretFieldsFor = (
  model: string,
  extraSecretFields?: readonly string[],
): ReadonlySet<string> =>
  new Set([
    ...sensitiveFieldsOf(model),
    ...encryptedKeyNamesForModel(model),
    ...(extraSecretFields ?? []),
  ]);

const throwSecretFieldError = (editorName: string, fieldPath: string): never => {
  throw new Error(
    `Editor "${editorName}": field "${fieldPath}" is marked secret/sensitive and must live in local React state, not Zustand`,
  );
};

const validateNoSecretFields = (
  editorName: string,
  value: unknown,
  forbidden: ReadonlySet<string>,
  path = '',
  seen = new WeakSet<object>(),
): void => {
  if (forbidden.size === 0 || value === null || typeof value !== 'object') return;
  if (seen.has(value)) return;
  seen.add(value);

  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i += 1) {
      validateNoSecretFields(editorName, value[i], forbidden, `${path}[${i}]`, seen);
    }
    return;
  }

  if (value instanceof Map) {
    for (const [entryKey, entryValue] of value.entries()) {
      const entryPath = path ? `${path}.${String(entryKey)}` : String(entryKey);
      if (typeof entryKey === 'string' && forbidden.has(entryKey)) {
        throwSecretFieldError(editorName, entryPath);
      }
      validateNoSecretFields(editorName, entryKey, forbidden, path, seen);
      validateNoSecretFields(editorName, entryValue, forbidden, entryPath, seen);
    }
  } else if (value instanceof Set) {
    let i = 0;
    for (const item of value) {
      validateNoSecretFields(editorName, item, forbidden, `${path}[${i}]`, seen);
      i += 1;
    }
  } else if (value instanceof URLSearchParams || value instanceof FormData) {
    for (const [entryKey, entryValue] of value.entries()) {
      const entryPath = path ? `${path}.${entryKey}` : entryKey;
      if (forbidden.has(entryKey)) throwSecretFieldError(editorName, entryPath);
      validateNoSecretFields(editorName, entryValue, forbidden, entryPath, seen);
    }
  }

  for (const [field, fieldValue] of Object.entries(value)) {
    const fieldPath = path ? `${path}.${field}` : field;
    if (forbidden.has(field)) throwSecretFieldError(editorName, fieldPath);
    validateNoSecretFields(editorName, fieldValue, forbidden, fieldPath, seen);
  }
};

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

export const isStaleCleanEntry = <
  T extends object,
  P extends string = string,
  R extends boolean = boolean,
>(
  entry: EditorEntry<T, P, R> | undefined,
  baseline: T | undefined,
): boolean =>
  Boolean(
    entry &&
      !entry.isDirty &&
      baseline !== undefined &&
      !isEqualValue(entry.baseline, baseline) &&
      !(entry.staleBaseline !== undefined && isEqualValue(entry.staleBaseline, baseline)),
  );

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

  const modelParties: readonly string[] =
    definition.model in PolymorphismRegistry
      ? polymorphicPartiesOf(definition.model as keyof typeof PolymorphismRegistry)
      : [];
  const requiresParty = modelParties.some((party) => party !== 'owner');
  const allowedParties = modelParties.length > 0 ? new Set(modelParties) : null;

  const serializeKey = (key: Key): string => {
    if (requiresParty && !key.party) {
      throw new Error(
        `Editor "${name}": party is required for ${definition.model} (${modelParties.join(' | ')})`,
      );
    }
    if (key.party !== undefined && allowedParties && !allowedParties.has(key.party)) {
      throw new Error(
        `Editor "${name}": invalid party "${key.party}" for ${definition.model} (${modelParties.join(' | ')})`,
      );
    }
    return editorKey(key);
  };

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

      const reconciled = reconcileSaved(saved, current, submitted);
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
