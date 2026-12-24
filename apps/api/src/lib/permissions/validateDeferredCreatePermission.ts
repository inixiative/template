/**
 * @atlas
 * @kind validator
 * @partOf primitive:authz
 * @uses primitive:authz
 */

import { castArray } from '@template/shared/utils/castArray';
import { omit } from 'es-toolkit';
import type { Context } from 'hono';
import { pseudoRecordOfSubmodel } from '#/lib/permissions/pseudoRecordOfSubmodel';
import { validatePseudoRecordsPermission } from '#/lib/permissions/validatePseudoRecordsPermission';
import type { DeferredCreateAuthorization } from '#/lib/routeTemplates/utils/deferredCreateAuthorization';
import type { AppEnv } from '#/types/appEnv';

const PERMISSION_RULES_FIELDS = ['permissionRules', 'tenantPermissionRules'] as const;

export const validateDeferredCreatePermission = async (
  c: Context<AppEnv>,
  deferredAuthorization: DeferredCreateAuthorization,
  validatedInput: unknown,
): Promise<void> => {
  const validatedItems = castArray(validatedInput) as Record<string, unknown>[];
  const submodelPseudoRecord = deferredAuthorization.isSubmodel ? pseudoRecordOfSubmodel(c) : null;

  const pseudoRecords = validatedItems.map((validatedItem) => ({
    ...omit(validatedItem, PERMISSION_RULES_FIELDS),
    ...submodelPseudoRecord?.pseudoRecord,
    id: '',
  }));

  await validatePseudoRecordsPermission(c, deferredAuthorization.model, pseudoRecords, 'create');
};
