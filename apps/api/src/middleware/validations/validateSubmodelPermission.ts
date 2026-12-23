/**
 * @atlas
 * @kind validator, middleware
 * @partOf primitive:authz
 * @uses primitive:authz
 */
import type { Action } from '@template/permissions/client';
import type { MiddlewareHandler } from 'hono';
import { pseudoRecordOfSubmodel } from '#/lib/permissions/pseudoRecordOfSubmodel';
import { validatePseudoRecordsPermission } from '#/lib/permissions/validatePseudoRecordsPermission';
import type { AppEnv } from '#/types/appEnv';

export const validateSubmodelPermission =
  (action: Action): MiddlewareHandler<AppEnv> =>
  async (c, next) => {
    const { submodel, pseudoRecord } = pseudoRecordOfSubmodel(c);
    await validatePseudoRecordsPermission(c, submodel, [{ id: '', ...pseudoRecord }], action);

    await next();
  };
