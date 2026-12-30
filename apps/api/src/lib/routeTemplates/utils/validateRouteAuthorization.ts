/**
 * @atlas
 * @kind validator
 * @partOf primitive:routeTemplates
 * @uses none
 */
import type { ResolvedRouteArgs } from '#/lib/routeTemplates/types';
import { AUTHORIZATION_KEYS } from '#/lib/routeTemplates/utils/routeAuthorization';
import { selfAuthorizedRoutes } from '#/modules/selfAuthorizedRoutes';

/** Refuses, while the app boots, a route that does not declare exactly one way it is authorized. */
export const validateRouteAuthorization = (routeArgs: ResolvedRouteArgs): void => {
  const declared = [
    ...(routeArgs.admin ? ['admin'] : []),
    ...(routeArgs.internal ? ['internal'] : []),
    ...AUTHORIZATION_KEYS.filter((key) => key in routeArgs),
  ];
  const refuse = (problem: string) => {
    throw new Error(`${routeArgs.operationId}: ${problem}`);
  };

  if (!declared.length)
    refuse(`must declare one of ${AUTHORIZATION_KEYS.join(', ')} (or admin/internal)`);
  if (declared.length > 1) refuse(`${declared.join(', ')} are mutually exclusive`);
  const empty = AUTHORIZATION_KEYS.find((key) => key in routeArgs && !routeArgs[key]);
  if (empty) refuse(`${empty} is declared as ${routeArgs[empty]}`);
  if (routeArgs.submodelPermission && !routeArgs.submodel)
    refuse('submodelPermission requires submodel');
  if (routeArgs.selfAuthorized && !Object.hasOwn(selfAuthorizedRoutes, routeArgs.selfAuthorized))
    refuse(
      `selfAuthorized '${routeArgs.selfAuthorized}' is not registered in selfAuthorizedRoutes`,
    );
  if (routeArgs.selfAuthorized && routeArgs.selfAuthorized !== routeArgs.operationId)
    refuse(
      `selfAuthorized '${routeArgs.selfAuthorized}' must match operationId '${routeArgs.operationId}'`,
    );
  if (routeArgs.static && !routeArgs.public) refuse('static requires public: true');
  if (routeArgs.static && routeArgs.operation !== 'read')
    refuse('static is only allowed on read routes');
};
