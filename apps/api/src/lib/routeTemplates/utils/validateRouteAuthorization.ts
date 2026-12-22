/**
 * @atlas
 * @kind validator
 * @partOf primitive:routeTemplates
 * @uses none
 */
import { isAccessorName } from '@template/db';
import type { RouteArgs } from '#/lib/routeTemplates/types';
import { deferredCreateAuthorization } from '#/lib/routeTemplates/utils/deferredCreateAuthorization';
import { AUTHORIZATION_KEYS } from '#/lib/routeTemplates/utils/routeAuthorization';
import { selfAuthorizedRoutes } from '#/modules/selfAuthorizedRoutes';

export type RouteAuthorizationValidationOptions = {
  hasLoadedResource?: boolean;
};

/** Refuses, while the app boots, a route that does not declare exactly one way it is authorized. */
export const validateRouteAuthorization = (
  args: RouteArgs,
  operationId: string,
  { hasLoadedResource = false }: RouteAuthorizationValidationOptions = {},
): void => {
  const declared = [
    ...(args.admin ? ['admin'] : []),
    ...(args.internal ? ['internal'] : []),
    ...AUTHORIZATION_KEYS.filter((key) => key in args),
  ];
  const refuse = (problem: string) => {
    throw new Error(`${operationId}: ${problem}`);
  };

  if (!declared.length)
    refuse(`must declare one of ${AUTHORIZATION_KEYS.join(', ')} (or admin/internal)`);
  if (declared.length > 1) refuse(`${declared.join(', ')} are mutually exclusive`);
  const empty = AUTHORIZATION_KEYS.find((key) => key in args && !args[key]);
  if (empty) refuse(`${empty} is declared as ${args[empty]}`);
  if (args.submodelPermission && !args.submodel) refuse('submodelPermission requires submodel');
  if (!args.submodel && args.permission === 'create' && hasLoadedResource)
    refuse("top-level permission 'create' cannot be used on a route with a loaded :id resource");
  if (!args.submodel && args.permission === 'create' && !isAccessorName(args.model))
    refuse(`permission 'create' requires a model accessor (got '${args.model}')`);
  if (args.submodelPermission === 'create' && args.submodel && !isAccessorName(args.submodel))
    refuse(`submodelPermission 'create' requires a model accessor (got '${args.submodel}')`);
  const deferredAuthorization = deferredCreateAuthorization(args);
  if (deferredAuthorization?.inputTarget === 'json' && args.bodyRequired === false)
    refuse('deferred create authorization requires a required JSON body');
  if (args.selfAuthorized && !Object.hasOwn(selfAuthorizedRoutes, args.selfAuthorized))
    refuse(`selfAuthorized '${args.selfAuthorized}' is not registered in selfAuthorizedRoutes`);
  if (args.selfAuthorized && args.selfAuthorized !== operationId)
    refuse(`selfAuthorized '${args.selfAuthorized}' must match operationId '${operationId}'`);
};
