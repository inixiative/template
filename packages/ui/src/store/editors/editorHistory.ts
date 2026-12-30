/**
 * @atlas
 * @kind utils, store
 * @partOf primitive:ui
 * @uses none
 */
import { isEqualValue } from '@inixiative/json-rules';
import type { EditorEntry } from '@template/ui/store/types/editors';
import { omit } from 'es-toolkit';

export const appendEditorVersion = <T extends object>(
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

export const reconcileSavedDraft = <T extends object>(saved: T, current: T, submitted?: T): T => {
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
