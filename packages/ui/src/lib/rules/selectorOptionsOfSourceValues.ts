/**
 * @atlas
 * @kind utils
 * @partOf primitive:ui
 * @uses none
 */
import type { PickOption, SourceValues } from '@inixiative/rules-builder';

export const selectorOptionsOfSourceValues = (
  options: SourceValues['options'] | undefined,
): PickOption[] =>
  (options ?? []).map((option) => ({
    value: String(option.value),
    label: option.label ?? String(option.value),
    ...(option.groups?.length ? { groups: option.groups } : {}),
  }));
