/**
 * @atlas
 * @kind utils
 * @partOf primitive:routeTemplates
 * @uses primitive:authz
 */
import type { MiddlewareHandler } from 'hono';
import type { ResolvedRouteArgs } from '#/lib/routeTemplates/types';
import { deferredCreateAuthorization } from '#/lib/routeTemplates/utils/deferredCreateAuthorization';
import { validateAuthenticatedMiddleware } from '#/middleware/auth/validateAuthenticatedMiddleware';
import { validateInternalSecret } from '#/middleware/validations/validateInternalSecret';
import { validatePermission } from '#/middleware/validations/validatePermission';
import { validateSubmodelPermission } from '#/middleware/validations/validateSubmodelPermission';
import { validateSuperadmin } from '#/middleware/validations/validateSuperadmin';
import { selfAuthorizedRouteRequiresAuthentication } from '#/modules/selfAuthorizedRoutes';

export const routeAuthorizationMiddleware = (routeArgs: ResolvedRouteArgs): MiddlewareHandler[] => {
  if (routeArgs.admin) return [validateSuperadmin];
  if (routeArgs.internal) return [validateInternalSecret];
  if (routeArgs.authenticated) return [validateAuthenticatedMiddleware];
  if (deferredCreateAuthorization(routeArgs)) return [validateAuthenticatedMiddleware];
  if (routeArgs.permission) return [validatePermission(routeArgs.permission)];
  if (routeArgs.submodelPermission)
    return [validateSubmodelPermission(routeArgs.submodelPermission)];
  if (
    routeArgs.selfAuthorized &&
    selfAuthorizedRouteRequiresAuthentication(routeArgs.selfAuthorized)
  )
    return [validateAuthenticatedMiddleware];
  return [];
};
