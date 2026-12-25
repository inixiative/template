/**
 * @atlas
 * @kind utils
 * @partOf infrastructure:prisma
 * @uses none
 */
import { fieldOf, hasModelColumn } from '@inixiative/field-map';
import { prismaMap } from '@template/db/generated/prismaMap';
import { type ModelName, modelNames } from '@template/db/utils/modelNames';

/** Whether a model soft-deletes: it has a `deletedAt` column. */
export const hasDeletedAt = (modelName: string): boolean =>
  fieldOf(prismaMap, modelName, 'deletedAt') !== undefined;

/** The models that store per-row permission rules: they have a `permissionRules` column. */
export const PERMISSION_RULES_MODELS: readonly ModelName[] = modelNames.filter((modelName) =>
  hasModelColumn(prismaMap, modelName, 'permissionRules'),
);
