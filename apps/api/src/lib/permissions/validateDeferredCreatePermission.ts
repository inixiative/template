/**
 * @atlas
 * @kind validator
 * @partOf primitive:authz
 * @uses primitive:authz
 */
import type { Context } from 'hono';
import { castArray, omit } from 'lodash-es';
import { pseudoRecordOfSubmodel } from '#/lib/permissions/pseudoRecordOfSubmodel';
import { validateRecordsPermission } from '#/lib/permissions/validateRecordPermission';
import type { DeferredCreateAuthorization } from '#/lib/routeTemplates/utils/deferredCreateAuthorization';
import type { AppEnv } from '#/types/appEnv';

const PERMISSION_RULES_FIELDS = ['permissionRules', 'tenantPermissionRules'] as const;

export const validateDeferredCreatePermission = async (
  c: Context<AppEnv>,
  deferredAuthorization: DeferredCreateAuthorization,
  validatedInput: unknown,
): Promise<void> => {
  const validatedItems = castArray(validatedInput) as Record<string, unknown>[];
  const submodelPseudoRecord =
    deferredAuthorization.kind === 'submodel' ? pseudoRecordOfSubmodel(c) : null;

  const pseudoRecords = validatedItems.map((validatedItem) => ({
    ...omit(validatedItem, PERMISSION_RULES_FIELDS),
    ...submodelPseudoRecord?.pseudoRecord,
    id: '',
  }));

  await validateRecordsPermission(
    c.get('permix'),
    deferredAuthorization.model,
    pseudoRecords,
    'create',
  );
};
