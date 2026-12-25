/**
 * @atlas
 * @kind utils
 * @partOf infrastructure:prisma
 */
import { type IndexEntry, modelOf } from '@inixiative/field-map';
import { prismaMap } from '@template/db/generated/prismaMap';

/** True when the model declares a GIN index giving the column the `gin_trgm_ops` operator class. */
export const hasTrigramIndex = (model: string, fieldName: string): boolean => {
  const indexes: readonly IndexEntry[] = modelOf(prismaMap, model)?.indexes ?? [];
  return indexes.some((index) => index.type === 'Gin' && index.ops?.[fieldName] === 'gin_trgm_ops');
};
