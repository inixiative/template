/**
 * @atlas
 * @kind validator, middleware
 * @partOf primitive:authz
 * @uses infrastructure:prisma, primitive:authz
 */
import { injectAncestorOwnerKeys, toModelName } from '@template/db';
import type { Action } from '@template/permissions/client';
import type { MiddlewareHandler } from 'hono';
import {
  ancestorOwnerLookupForContext,
  pseudoRecordOfSubmodel,
} from '#/lib/permissions/pseudoRecordOfSubmodel';
import { validateRecordPermission } from '#/lib/permissions/validateRecordPermission';
import type { AppEnv } from '#/types/appEnv';

export const validateSubmodelPermission =
  (action: Action): MiddlewareHandler<AppEnv> =>
  async (c, next) => {
    const { submodel, pseudoRecord } = pseudoRecordOfSubmodel(c);
    const record = { id: '', ...pseudoRecord };
    await injectAncestorOwnerKeys(toModelName(submodel), record, ancestorOwnerLookupForContext(c));
    await validateRecordPermission(c.get('permix'), submodel, record, action);

    await next();
  };
