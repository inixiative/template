/**
 * @atlas
 * @kind query
 * @partOf infrastructure:prisma
 * @uses none
 */
import type { FieldEntry } from '@inixiative/field-map';
import { isRawWhereLeaf } from '@template/db';
import { isEmpty, map, omit, pick, pickBy, without } from 'lodash-es';
import type { PrismaOperators, PrismaWhere } from '#/lib/prisma/searchToPrismaWhere/types';

export const prismaOperatorsToWheresPrismaAccepts = (
  name: string,
  field: FieldEntry,
  prismaOperators: PrismaOperators,
): PrismaWhere[] => {
  // why: a raw where leaf takes a field's whole place in the where, so it cannot sit beside other operators.
  const rawWhereLeaves = pickBy(prismaOperators, (value) => isRawWhereLeaf(value));
  const leafWheres = map(rawWhereLeaves, (leaf) => ({ [name]: leaf }));
  const rest: PrismaOperators = omit(prismaOperators, Object.keys(rawWhereLeaves));
  if (isEmpty(omit(rest, 'mode'))) return leafWheres;

  // why: Prisma rejects a NULL member inside `in`, so NULL becomes an OR arm of `in` alone and the
  // sibling operators stay ANDed outside it.
  if (Array.isArray(rest.in) && rest.in.includes(null)) {
    const mode = pick(rest, 'mode');
    const others = omit(rest, ['in', 'mode']);
    return [
      ...leafWheres,
      { OR: [{ [name]: { in: without(rest.in, null), ...mode } }, { [name]: null }] },
      ...(isEmpty(others) ? [] : [{ [name]: { ...others, ...mode } }]),
    ];
  }

  // why: Prisma 7 list filters accept at most one operator per object.
  if (field.isList) return map(rest, (value, operator) => ({ [name]: { [operator]: value } }));

  return [...leafWheres, { [name]: rest }];
};
