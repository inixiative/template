/**
 * @atlas
 * @kind utils
 * @partOf primitive:routeTemplates
 * @uses primitive:authz
 */
import type { MiddlewareHandler } from 'hono';
import type { RouteArgs } from '#/lib/routeTemplates/types';
import { AUTHORIZATION_KEYS } from '#/lib/routeTemplates/utils/routeAuthorization';
import { validateInternalSecret } from '#/middleware/validations/validateInternalSecret';
import { validatePermission } from '#/middleware/validations/validatePermission';
import { validateSubmodelPermission } from '#/middleware/validations/validateSubmodelPermission';
import { validateSuperadmin } from '#/middleware/validations/validateSuperadmin';
import { selfAuthorizedRoutes } from '#/modules/selfAuthorizedRoutes';

export const routeAuthorizationMiddleware = (
  args: RouteArgs,
  operationId: string,
): MiddlewareHandler[] => {
  const declaredAuthorizationKeys = AUTHORIZATION_KEYS.filter((key) => key in args);
  const activeModes = [
    ...(args.admin ? ['admin'] : []),
    ...(args.internal ? ['internal'] : []),
    ...declaredAuthorizationKeys,
  ];

  if (activeModes.length === 0) {
    throw new Error(
      `${operationId}: must declare one of ${AUTHORIZATION_KEYS.join(', ')} (or admin/internal)`,
    );
  }
  if (activeModes.length > 1) {
    throw new Error(`${operationId}: ${activeModes.join(', ')} are mutually exclusive`);
  }
  if (declaredAuthorizationKeys.some((key) => args[key] === undefined)) {
    throw new Error(`${operationId}: ${declaredAuthorizationKeys[0]} is declared with no value`);
  }
  if ('public' in args && args.public !== true) {
    throw new Error(`${operationId}: public must be true`);
  }
  if (args.submodelPermission !== undefined && !args.submodel) {
    throw new Error(`${operationId}: submodelPermission requires submodel`);
  }
  if (args.selfAuthorized !== undefined) {
    if (!Object.hasOwn(selfAuthorizedRoutes, args.selfAuthorized)) {
      throw new Error(
        `${operationId}: selfAuthorized '${args.selfAuthorized}' is not registered in selfAuthorizedRoutes`,
      );
    }
    if (args.selfAuthorized !== operationId) {
      throw new Error(
        `${operationId}: selfAuthorized '${args.selfAuthorized}' must match operationId '${operationId}'`,
      );
    }
    return [];
  }
  if (args.admin) return [validateSuperadmin];
  if (args.internal) return [validateInternalSecret];
  if (args.permission !== undefined) return [validatePermission(args.permission)];
  if (args.submodelPermission !== undefined) {
    return [validateSubmodelPermission(args.submodelPermission)];
  }
  return [];
};
