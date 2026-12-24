import { fieldOf, hasModelColumn } from '@inixiative/field-map';
import { prismaMap } from '@template/db/generated/prismaMap';

export const namesColumnOrPathIntoJsonColumn = (model: string, path: string): boolean => {
  const [field, ...keys] = path.split('.');
  if (!keys.length) return hasModelColumn(prismaMap, model, field);
  const column = fieldOf(prismaMap, model, field);
  return column?.kind === 'scalar' && column.type === 'Json';
};
