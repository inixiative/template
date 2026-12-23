import { fieldAtPath } from '@inixiative/field-map';
import { prismaMap } from '@template/db/generated/prismaMap';
import type { PrismaOperators, PrismaWhere } from '#/lib/prisma/searchToPrismaWhere/types';
/**
 * @atlas
 * @kind query
 * @partOf infrastructure:prisma
 * @uses none
 */

export const nestPrismaOperatorsUnderPath = (
  model: string,
  path: string,
  prismaOperators: PrismaOperators,
): PrismaWhere => {
  const [name = '', ...rest] = path.split('.');
  if (!rest.length) return { [name]: prismaOperators };

  const field = fieldAtPath(prismaMap, model, name)!;
  const nested = nestPrismaOperatorsUnderPath(field.type, rest.join('.'), prismaOperators);
  return { [name]: field.kind === 'object' && field.isList ? { some: nested } : nested };
};
