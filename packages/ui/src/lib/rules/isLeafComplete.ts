/**
 * @atlas
 * @kind utils
 * @partOf primitive:ui
 * @uses none
 */
import type { LeafNode } from '@inixiative/rules-builder';

const isIncompleteValue = (value: unknown): boolean => {
  if (value === '') return true;
  if (!Array.isArray(value)) return false;
  return value.length === 0 || value.some((bound) => bound === '' || bound == null);
};

export const isLeafComplete = (leaf?: LeafNode): boolean => {
  if (!leaf) return false;
  if (leaf.leafKind === 'boolean') return true;
  if (!leaf.field?.value || !leaf.operator?.value) return false;
  const current = leaf.value?.current;
  return current != null && !isIncompleteValue(current);
};
