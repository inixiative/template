/**
 * @atlas
 * @kind utils
 * @partOf primitive:routeTemplates
 * @uses primitive:authz
 */
import type { MiddlewareHandler } from 'hono';
import type { RouteArgs } from '#/lib/routeTemplates/types';
import { deferredCreateAuthorization } from '#/lib/routeTemplates/utils/deferredCreateAuthorization';
import {
  type RouteAuthorizationValidationOptions,
  validateRouteAuthorization,
} from '#/lib/routeTemplates/utils/validateRouteAuthorization';
import { validateAuthenticatedMiddleware } from '#/middleware/auth/validateAuthenticatedMiddleware';
import { validateInternalSecret } from '#/middleware/validations/validateInternalSecret';
import { validatePermission } from '#/middleware/validations/validatePermission';
import { validateSubmodelPermission } from '#/middleware/validations/validateSubmodelPermission';
import { validateSuperadmin } from '#/middleware/validations/validateSuperadmin';

export const routeAuthorizationMiddleware = (
  args: RouteArgs,
  operationId: string,
  options?: RouteAuthorizationValidationOptions,
): MiddlewareHandler[] => {
  validateRouteAuthorization(args, operationId, options);

  if (args.admin) return [validateSuperadmin];
  if (args.internal) return [validateInternalSecret];
  if (args.authenticated) return [validateAuthenticatedMiddleware];
  if (deferredCreateAuthorization(args)) return [validateAuthenticatedMiddleware];
  if (args.permission) return [validatePermission(args.permission)];
  if (args.submodelPermission) return [validateSubmodelPermission(args.submodelPermission)];
  return [];
};
