/**
 * @atlas
 * @kind validator
 * @partOf primitive:authz
 * @uses infrastructure:prisma, primitive:authz, primitive:errors
 */
import { carryOwnerKeys, toModelName } from '@template/db';
import type { Context } from 'hono';
import { castArray, isPlainObject, omit } from 'lodash-es';
import { makeError } from '#/lib/errors';
import { pseudoRecordOfSubmodel } from '#/lib/permissions/pseudoRecordOfSubmodel';
import { validateRecordsPermission } from '#/lib/permissions/validateRecordPermission';
import type { DeferredCreateAuthorization } from '#/lib/routeTemplates/utils/deferredCreateAuthorization';
import type { AppEnv } from '#/types/appEnv';

const PERMISSION_RULE_FIELDS = ['permissionRules', 'tenantPermissionRules'] as const;

export const validateDeferredCreatePermission = async (
  c: Context<AppEnv>,
  deferredAuthorization: DeferredCreateAuthorization,
  validatedInput: unknown,
): Promise<void> => {
  const validatedItems = castArray(validatedInput);
  if (validatedItems.length === 0 || !validatedItems.every(isPlainObject)) {
    throw makeError({ status: 403, message: 'Access denied' });
  }

  const submodelPseudoRecord =
    deferredAuthorization.kind === 'submodel' ? pseudoRecordOfSubmodel(c) : null;

  if (submodelPseudoRecord) {
    const owner = c.get('resource') as Record<string, unknown> | null;
    const ownerType = c.get('resourceType');
    const ownerModel = ownerType ? toModelName(ownerType) : null;
    await carryOwnerKeys(
      toModelName(deferredAuthorization.model),
      submodelPseudoRecord.pseudoRecord,
      (carriedModel, id) =>
        owner && carriedModel === ownerModel && id === owner.id ? owner : null,
    );
  }

  const pseudoRecords = (validatedItems as Record<string, unknown>[]).map((validatedItem) => ({
    ...omit(validatedItem, PERMISSION_RULE_FIELDS),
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
