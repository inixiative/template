/**
 * @atlas
 * @kind utils
 * @partOf infrastructure:prisma
 */
import { relationTarget } from '@inixiative/field-map';
import { hasTrigramIndex } from '@template/db';
import { prismaMap } from '@template/db/generated/prismaMap';

export type TrigramColumn = { model: string; fieldName: string };

export const trigramColumnAtPath = (
  rootModel: string,
  schemaPath: string,
): TrigramColumn | undefined => {
  const segments = schemaPath.split('.');
  const fieldName = segments.pop();
  if (!fieldName) return undefined;
  const model = segments.length ? relationTarget(prismaMap, rootModel, segments) : rootModel;
  return model && hasTrigramIndex(model, fieldName) ? { model, fieldName } : undefined;
};
