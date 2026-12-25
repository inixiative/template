/**
 * @atlas
 * @kind utils
 * @partOf infrastructure:prisma
 * @uses none
 */
import { fieldAtPath } from '@inixiative/field-map';
import { prismaMap } from '@template/db/generated/prismaMap';

export const crossesToMany = (model: string, path: string): boolean => {
  const names = path.split('.');
  return names.some((_, depth) => {
    const field = fieldAtPath(prismaMap, model, names.slice(0, depth + 1).join('.'));
    return field?.kind === 'object' && Boolean(field.isList);
  });
};
