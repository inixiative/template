/**
 * @atlas
 * @kind utils
 * @partOf infrastructure:prisma
 */
import { relationTarget } from '@inixiative/field-map';
import { type ModelName, toModelName } from '@template/db';
import { prismaMap } from '@template/db/generated/prismaMap';

export const modelAtPrefix = (rootModel: ModelName, relationPrefix: string): ModelName => {
  if (!relationPrefix) return rootModel;
  return toModelName(relationTarget(prismaMap, rootModel, relationPrefix) as string);
};
