/**
 * @atlas
 * @kind utils
 * @partOf primitive:ui
 * @uses none
 */
import type { SourceValues } from '@inixiative/rules-builder';

// why: matched on the whole path under the relation, never the tail, so a same-named field elsewhere cannot leak its values in
export const dedicatedSourceValues = (
  sourceValues: SourceValues[] | undefined,
  relation: string | undefined,
  field: string,
): SourceValues | undefined => {
  if (!relation) return undefined;
  const segments = field.split('.');
  const tail = segments.pop();
  const dedicatedPath = [relation, ...segments].join('.');
  return (sourceValues ?? []).find((entry) => {
    if (entry.field !== tail || !entry.path || !entry.options?.length) return false;
    const path = String(entry.path);
    return path === dedicatedPath || path.endsWith(`.${dedicatedPath}`);
  });
};
