/**
 * @atlas
 * @kind utils
 * @partOf infrastructure:prisma
 * @uses none
 */
import { Prisma } from '@template/db/generated/client/client';
import { ATTRIBUTE_COLUMN_NAMES, AttributeValidationError } from '@template/shared/attributes';

/** Refuses `Prisma.JsonNull` in a typed column: it reads back as `null` but counts as a stored value. */
export const assertNoJsonNull = (model: string, row: Record<string, unknown>): void => {
  const column = ATTRIBUTE_COLUMN_NAMES.find((name) => row[name] === Prisma.JsonNull);
  if (!column) return;
  throw new AttributeValidationError([
    {
      code: 'invalid_attribute_json_null',
      message: `${model}.${column}: Prisma.JsonNull is not allowed; use Prisma.DbNull to store SQL NULL`,
      path: [column],
    },
  ]);
};
