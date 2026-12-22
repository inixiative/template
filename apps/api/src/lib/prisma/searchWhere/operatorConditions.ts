/**
 * @atlas
 * @kind query
 * @partOf infrastructure:prisma
 * @uses none
 */
import type { FieldEntry } from '@inixiative/field-map';
import { isRawWhereLeaf } from '@template/db';
import { isEmpty, map, omit, pick, pickBy, without } from 'lodash-es';

export const operatorConditions = (
  key: string,
  field: FieldEntry,
  operators: Record<string, unknown>,
): Record<string, unknown>[] => {
  // why: a raw-where leaf fills a field's whole filter object, so it cannot sit beside other operators.
  const rawWhereLeaves = pickBy(operators, (value) => isRawWhereLeaf(value));
  const leafConditions = map(rawWhereLeaves, (leaf) => ({ [key]: leaf }));
  const rest: Record<string, unknown> = omit(operators, Object.keys(rawWhereLeaves));
  if (isEmpty(omit(rest, 'mode'))) return leafConditions;

  // why: Prisma rejects a NULL member inside `in`, so NULL becomes an OR arm of `in` alone and the
  // sibling operators stay ANDed outside it.
  if (Array.isArray(rest.in) && rest.in.includes(null)) {
    const mode = pick(rest, 'mode');
    const others = omit(rest, ['in', 'mode']);
    return [
      ...leafConditions,
      { OR: [{ [key]: { in: without(rest.in, null), ...mode } }, { [key]: null }] },
      ...(isEmpty(others) ? [] : [{ [key]: { ...others, ...mode } }]),
    ];
  }

  // why: Prisma 7 list filters accept at most one operator per object.
  if (field.isList) return map(rest, (value, operator) => ({ [key]: { [operator]: value } }));

  return [...leafConditions, { [key]: rest }];
};
