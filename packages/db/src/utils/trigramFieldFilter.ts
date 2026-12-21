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
import type { TrigramFieldOperator } from '@template/shared/bracketQuery';

// Compiles a PostgreSQL trigram similarity predicate (`%` or `<%`) into a rawWhere
// leaf filter anchored on the indexed column itself.
export const trigramFieldFilter = (
  model: string,
  fieldName: string,
  operator: TrigramFieldOperator,
  term: string,
): Record<string, unknown> => {
  if (!hasTrigramIndex(model, fieldName)) {
    throw new Error(`trigramFieldFilter: ${model}.${fieldName} has no trigram index`);
  }
  const entry = fieldOf(prismaMap, model, fieldName);
  if (!entry || !hasColumn(entry)) {
    throw new Error(`trigramFieldFilter: unknown column ${model}.${fieldName}`);
  }
  const dbColumn = columnName(entry, fieldName);
  const fragment =
    operator === 'similar'
      ? Prisma.sql`CAST(${term} AS text) % ${column(dbColumn)}`
      : Prisma.sql`CAST(${term} AS text) <% ${column(dbColumn)}`;
  const leaf = rawWhere(fragment, {
    anchorField: fieldName,
    anchorColumn: dbColumn,
    name: `trigram:${operator}:${model}.${fieldName}`,
  });
  return leaf[fieldName] as unknown as Record<string, unknown>;
};
