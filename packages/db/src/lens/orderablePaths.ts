/**
 * @atlas
 * @kind utils
 * @partOf infrastructure:prisma
 * @uses none
 */
import { type LensNarrowing, toManyHop, walkLensPath } from '@inixiative/json-rules';
import { searchablePaths } from '@template/db/lens/searchablePaths';

const NON_ORDERABLE_TYPES = new Set(['Json', 'Bytes']);
// why: Prisma BoolFilter and Enum*Filter do not support gt/lt needed for keyset cursor seeks
const NON_CURSOR_ORDERABLE_TYPES = new Set(['Json', 'Bytes', 'Boolean']);

type OrderableFieldShape = {
  readonly kind: string;
  readonly type?: string;
  readonly isRequired?: boolean;
  readonly isList?: boolean;
};

export const isCursorOrderableField = (field: OrderableFieldShape | undefined): boolean =>
  Boolean(
    field &&
      field.kind === 'scalar' &&
      field.isRequired &&
      !field.isList &&
      field.type !== undefined &&
      !NON_CURSOR_ORDERABLE_TYPES.has(field.type),
  );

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
