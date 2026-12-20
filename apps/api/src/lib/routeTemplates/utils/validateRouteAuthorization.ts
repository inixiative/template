/**
 * @atlas
 * @kind validator
 * @partOf primitive:routeTemplates
 * @uses none
 */
import type { RouteArgs } from '#/lib/routeTemplates/types';
import { AUTHORIZATION_KEYS } from '#/lib/routeTemplates/utils/routeAuthorization';
import { selfAuthorizedRoutes } from '#/modules/selfAuthorizedRoutes';

/** Refuses, while the app boots, a route that does not declare exactly one way it is authorized. */
export const validateRouteAuthorization = (args: RouteArgs, operationId: string): void => {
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
  const [empty] = AUTHORIZATION_KEYS.filter((key) => key in args && !args[key]);
  if (empty) refuse(`${empty} is declared as ${args[empty]}`);
  if (args.submodelPermission && !args.submodel) refuse('submodelPermission requires submodel');
  if (args.selfAuthorized && !Object.hasOwn(selfAuthorizedRoutes, args.selfAuthorized))
    refuse(`selfAuthorized '${args.selfAuthorized}' is not registered in selfAuthorizedRoutes`);
  if (args.selfAuthorized && args.selfAuthorized !== operationId)
    refuse(`selfAuthorized '${args.selfAuthorized}' must match operationId '${operationId}'`);
};
