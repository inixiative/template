import { fieldAtPath } from '@inixiative/field-map';
import { prismaMap } from '@template/db/generated/prismaMap';
import type { PrismaFilter, PrismaWhere } from '#/lib/prisma/searchToPrismaWhere/types';
/**
 * @atlas
 * @kind query
 * @partOf infrastructure:prisma
 * @uses none
 */

export const nestPrismaFilterUnderPath = (
  model: string,
  path: string,
  prismaFilter: PrismaFilter,
): PrismaWhere => {
  const [name = '', ...rest] = path.split('.');
  if (!rest.length) return { [name]: prismaFilter };

  const field = fieldAtPath(prismaMap, model, name)!;
  const nested = nestPrismaFilterUnderPath(field.type, rest.join('.'), prismaFilter);
  return { [name]: field.kind === 'object' && field.isList ? { some: nested } : nested };
};
