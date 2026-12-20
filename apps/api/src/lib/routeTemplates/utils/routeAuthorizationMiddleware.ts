/**
 * @atlas
 * @kind utils
 * @partOf primitive:routeTemplates
 * @uses primitive:authz
 */
import { isAccessorName } from '@template/db';
import type { MiddlewareHandler } from 'hono';
import { resolveSubmodelPlacement } from '#/lib/permissions/pseudoRecordOfSubmodel';
import type { RouteArgs } from '#/lib/routeTemplates/types';
import { AUTHORIZATION_KEYS } from '#/lib/routeTemplates/utils/routeAuthorization';
import { validateAuthenticatedMiddleware } from '#/middleware/auth/validateAuthenticatedMiddleware';
import { validateInternalSecret } from '#/middleware/validations/validateInternalSecret';
import { validatePermission } from '#/middleware/validations/validatePermission';
import { validateSubmodelPermission } from '#/middleware/validations/validateSubmodelPermission';
import { validateSuperadmin } from '#/middleware/validations/validateSuperadmin';
import { Modules } from '#/modules/modules';
import { selfAuthorizedRoutes } from '#/modules/selfAuthorizedRoutes';

export const routeAuthorizationMiddleware = (
  args: RouteArgs,
  operationId: string,
): MiddlewareHandler[] => {
  const declaredAuthorizationKeys = AUTHORIZATION_KEYS.filter((key) => key in args);
  const declaredAuthorizations = [
    ...(args.admin ? ['admin'] : []),
    ...(args.internal ? ['internal'] : []),
    ...declaredAuthorizationKeys,
  ];

  if (declaredAuthorizations.length === 0) {
    throw new Error(
      `${operationId}: must declare one of ${AUTHORIZATION_KEYS.join(', ')} (or admin/internal)`,
    );
  }
  if (declaredAuthorizations.length > 1) {
    throw new Error(`${operationId}: ${declaredAuthorizations.join(', ')} are mutually exclusive`);
  }
  if (declaredAuthorizationKeys.some((key) => args[key] === undefined)) {
    throw new Error(`${operationId}: ${declaredAuthorizationKeys[0]} is declared with no value`);
  }
  if ('authenticated' in args && args.authenticated !== true) {
    throw new Error(`${operationId}: authenticated must be true`);
  }
  if ('public' in args && args.public !== true) {
    throw new Error(`${operationId}: public must be true`);
  }
  if (args.submodelPermission !== undefined) {
    if (!args.submodel) {
      throw new Error(`${operationId}: submodelPermission requires submodel`);
    }
    const ownerType = args.model === Modules.me ? Modules.user : args.model;
    if (!isAccessorName(args.submodel) || !isAccessorName(ownerType)) {
      throw new Error(
        `${operationId}: submodelPermission requires model accessors (got ${args.submodel} under ${ownerType})`,
      );
    }
    resolveSubmodelPlacement(args.submodel, ownerType);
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
  if (args.authenticated) return [validateAuthenticatedMiddleware];
  if (args.permission !== undefined) return [validatePermission(args.permission)];
  if (args.submodelPermission !== undefined) {
    return [validateSubmodelPermission(args.submodelPermission)];
  }
  return [];
};
