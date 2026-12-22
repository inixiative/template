/**
 * @atlas
 * @kind validator
 * @partOf primitive:authz
 * @uses infrastructure:prisma, primitive:authz, primitive:errors
 */
import { type HydratedRecord, hydrateMany } from '@template/db';
import { check } from '@template/permissions/rebac';
import type { Context } from 'hono';
import { isPlainObject, omit } from 'lodash-es';
import { makeError } from '#/lib/errors';
import { pseudoRecordOfSubmodel } from '#/lib/permissions/pseudoRecordOfSubmodel';
import type { DeferredCreateAuthorization } from '#/lib/routeTemplates/utils/deferredCreateAuthorization';
import type { AppEnv } from '#/types/appEnv';

const DRAFT_OMITTED_FIELDS = ['permissionRules', 'tenantPermissionRules'] as const;

const requireDraftObject = (value: unknown): Record<string, unknown> => {
  if (!isPlainObject(value)) {
    throw makeError({ status: 403, message: 'Access denied' });
  }
  return value as Record<string, unknown>;
};

const extractDrafts = (
  plan: DeferredCreateAuthorization,
  validatedInput: unknown,
): Record<string, unknown>[] => {
  if (plan.many) {
    if (!Array.isArray(validatedInput) || validatedInput.length === 0) {
      throw makeError({ status: 403, message: 'Access denied' });
    }
    return validatedInput.map(requireDraftObject);
  }
  return [plan.inputTarget === 'none' ? {} : requireDraftObject(validatedInput)];
};

export const validateDeferredCreatePermission = async (
  c: Context<AppEnv>,
  plan: DeferredCreateAuthorization,
  validatedInput: unknown,
): Promise<void> => {
  const drafts = extractDrafts(plan, validatedInput);
  const submodelAnchor = plan.kind === 'submodel' ? pseudoRecordOfSubmodel(c) : null;
  if (submodelAnchor && submodelAnchor.submodel !== plan.model) {
    throw new Error(
      `Deferred create authorization model mismatch: route declares ${plan.model} but context resolved ${submodelAnchor.submodel}`,
    );
  }
  const ownerFields = submodelAnchor ? submodelAnchor.pseudoRecord : {};

  const candidates = drafts.map(
    (draft) =>
      ({
        ...omit(draft, DRAFT_OMITTED_FIELDS),
        ...ownerFields,
        id: '',
      }) as HydratedRecord,
  );

  const hydrated = await hydrateMany(plan.model, candidates);
  const permix = c.get('permix');
  for (const record of hydrated) {
    if (!check(permix, plan.model, record, 'create')) {
      throw makeError({ status: 403, message: 'Access denied' });
    }
  }
};
