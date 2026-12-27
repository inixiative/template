/**
 * @atlas
 * @kind utils
 * @partOf infrastructure:prisma
 * @uses none
 */
import { type LensNarrowing, toManyHop, walkLensPath } from '@inixiative/json-rules';
import { isCursorOrderableField } from '@template/db/lens/isCursorOrderableField';
import { searchablePaths } from '@template/db/lens/searchablePaths';

const NON_ORDERABLE_TYPES = new Set(['Json', 'Bytes']);

export type OrderablePathsOptions = {
  cursor?: boolean;
};

export const orderablePaths = (
  filterLens: LensNarrowing,
  { cursor = false }: OrderablePathsOptions = {},
): string[] =>
  searchablePaths(filterLens).filter((path) => {
    const { hops } = walkLensPath(filterLens, path);
    const field = hops.at(-1)?.entry;
    if (!field || NON_ORDERABLE_TYPES.has(field.type) || toManyHop(hops.slice(0, -1))) return false;
    // why: cursor keyset seeks read lastRow[key] on the root model and use Prisma gt/lt bounds
    if (cursor && (hops.length !== 1 || !isCursorOrderableField(field))) return false;
    return true;
  });
