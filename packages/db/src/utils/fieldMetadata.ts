/**
 * @atlas
 * @kind utils
 * @partOf infrastructure:prisma
 * @uses none
 */
import { fieldOf } from '@inixiative/field-map';
import { prismaMap } from '@template/db/generated/prismaMap';
import { type ModelName, modelNames } from '@template/db/utils/modelNames';

/** Whether a model soft-deletes: it has a `deletedAt` column. */
export const hasDeletedAt = (modelName: string): boolean =>
  fieldOf(prismaMap, modelName, 'deletedAt') !== undefined;

/** Whether a model stores per-row permission rules: it has a `permissionRules` column. */
export const hasPermissionRules = (modelName: string): boolean =>
  fieldOf(prismaMap, modelName, 'permissionRules') !== undefined;

export const PERMISSION_RULES_MODELS: readonly ModelName[] = modelNames.filter(hasPermissionRules);
