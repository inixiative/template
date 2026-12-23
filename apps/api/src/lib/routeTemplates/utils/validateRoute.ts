/**
 * @atlas
 * @kind validator
 * @partOf primitive:routeTemplates
 * @uses primitive:authz
 */
import type { RouteArgs } from '#/lib/routeTemplates/types';
import { validateDeferredCreateRoute } from '#/lib/routeTemplates/utils/validateDeferredCreateRoute';
import { validateRouteAuthorization } from '#/lib/routeTemplates/utils/validateRouteAuthorization';

export type RouteValidationSetup = {
  operationId: string;
  skipId: boolean;
};

/** Runs route-level structural and authorization validators while routes are built at boot. */
export const validateRoute = (args: RouteArgs, setup: RouteValidationSetup): void => {
  validateRouteAuthorization(args, setup.operationId);
  validateDeferredCreateRoute(args, setup);
};
