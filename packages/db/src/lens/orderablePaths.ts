/**
 * @atlas
 * @kind utils
 * @partOf infrastructure:prisma
 * @uses none
 */
import { type LensNarrowing, toManyHop, walkLensPath } from '@inixiative/json-rules';
import { searchablePaths } from '@template/db/lens/searchablePaths';

const NON_ORDERABLE_TYPES = new Set(['Json', 'Bytes']);

export const orderablePaths = (filterLens: LensNarrowing): string[] =>
  searchablePaths(filterLens).filter((path) => {
    const { hops } = walkLensPath(filterLens, path);
    const field = hops.at(-1)?.entry;
    return field && !NON_ORDERABLE_TYPES.has(field.type) && !toManyHop(hops.slice(0, -1));
  });
