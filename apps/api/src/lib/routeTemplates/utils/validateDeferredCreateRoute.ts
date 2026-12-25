/**
 * @atlas
 * @kind validator
 * @partOf primitive:routeTemplates
 * @uses primitive:authz
 */
import { castArray } from '@template/shared/utils/castArray';
import type { ResolvedRouteArgs } from '#/lib/routeTemplates/types';
import { deferredCreateAuthorization } from '#/lib/routeTemplates/utils/deferredCreateAuthorization';

export const validateDeferredCreateRoute = (routeArgs: ResolvedRouteArgs): void => {
  if (routeArgs.permission === 'create' && (routeArgs.submodel || routeArgs.hasId)) {
    throw new Error(
      `${routeArgs.operationId}: permission 'create' cannot be checked on a loaded record; use submodelPermission`,
    );
  }

  if (!deferredCreateAuthorization(routeArgs)) return;

  if (routeArgs.middleware && castArray(routeArgs.middleware).length > 0) {
    throw new Error(
      `${routeArgs.operationId}: deferred create routes cannot declare route middleware (it would run before post-validation create authorization)`,
    );
  }
};
