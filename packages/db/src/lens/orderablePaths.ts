/**
 * @atlas
 * @kind utils
 * @partOf infrastructure:prisma
 * @uses none
 */
import {
  type FieldMapEntry,
  getLensRoot,
  type LensNarrowing,
  projectLens,
} from '@inixiative/json-rules';
import { crossesToMany } from '@template/db/lens/crossesToMany';
import { omitSensitiveFieldsFromLens } from '@template/db/lens/omitSensitiveFieldsFromLens';

const NON_ORDERABLE_TYPES = new Set(['Json', 'Bytes']);

const isOrderableLeaf = (entry: FieldMapEntry): boolean =>
  (entry.kind === 'scalar' || entry.kind === 'enum') && !NON_ORDERABLE_TYPES.has(entry.type);

export const orderablePaths = (filterLens: LensNarrowing): string[] => {
  const byPath = projectLens(omitSensitiveFieldsFromLens(filterLens));
  const rootKey = getLensRoot(filterLens).model;

  const paths: string[] = [];
  for (const [dottedPath, visit] of Object.entries(byPath)) {
    const prefix = dottedPath === rootKey ? '' : dottedPath.slice(rootKey.length + 1);
    if (crossesToMany(rootKey, prefix)) continue;
    for (const [fieldName, entry] of Object.entries(visit.fields)) {
      if (isOrderableLeaf(entry)) paths.push(prefix ? `${prefix}.${fieldName}` : fieldName);
    }
  }
  return paths;
};
