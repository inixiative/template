/**
 * @atlas
 * @kind utils
 * @partOf infrastructure:prisma
 * @uses none
 */
import { fieldAtPath } from '@inixiative/field-map';
import { getLensRoot, type LensNarrowing } from '@inixiative/json-rules';
import { prismaMap } from '@template/db/generated/prismaMap';
import { crossesToMany } from '@template/db/lens/crossesToMany';
import { searchablePaths } from '@template/db/lens/searchablePaths';

const NON_ORDERABLE_TYPES = new Set(['Json', 'Bytes']);

export const orderablePaths = (filterLens: LensNarrowing): string[] => {
  const { model } = getLensRoot(filterLens);
  return searchablePaths(filterLens).filter((path) => {
    const field = fieldAtPath(prismaMap, model, path);
    return field && !NON_ORDERABLE_TYPES.has(field.type) && !crossesToMany(model, path);
  });
};
