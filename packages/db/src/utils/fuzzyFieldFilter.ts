/**
 * @atlas
 * @kind utils
 * @partOf infrastructure:prisma
 * @uses primitive:shared
 */
import { columnName, fieldOf, hasColumn } from '@inixiative/field-map';
import { column, rawWhere } from '@inixiative/prisma-raw-where';
import { Prisma } from '@template/db/generated/client/client';
import { prismaMap } from '@template/db/generated/prismaMap';
import { hasTrigramIndex } from '@template/db/utils/hasTrigramIndex';

// Compiles PostgreSQL's word similarity predicate (`<%`) into a rawWhere
// leaf filter anchored on the indexed column itself.
export const fuzzyFieldFilter = (
  model: string,
  fieldName: string,
  term: string,
): Record<string, unknown> => {
  if (!hasTrigramIndex(model, fieldName)) {
    throw new Error(`fuzzyFieldFilter: ${model}.${fieldName} has no trigram index`);
  }
  const entry = fieldOf(prismaMap, model, fieldName);
  if (!entry || !hasColumn(entry)) {
    throw new Error(`fuzzyFieldFilter: unknown column ${model}.${fieldName}`);
  }
  const dbColumn = columnName(entry, fieldName);
  const leaf = rawWhere(Prisma.sql`CAST(${term} AS text) <% ${column(dbColumn)}`, {
    anchorField: fieldName,
    anchorColumn: dbColumn,
    name: `fuzzy:${model}.${fieldName}`,
  });
  return leaf[fieldName] as unknown as Record<string, unknown>;
};
