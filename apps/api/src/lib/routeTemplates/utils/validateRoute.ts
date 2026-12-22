/**
 * @atlas
 * @kind validator
 * @partOf primitive:routeTemplates
 * @uses primitive:authz
 */
import type { RouteArgs } from '#/lib/routeTemplates/types';
import { validateDeferredCreateRoute } from '#/lib/routeTemplates/utils/validateDeferredCreateRoute';
import { validateRouteAuthorization } from '#/lib/routeTemplates/utils/validateRouteAuthorization';

export type RouteValidationContext = {
  operationId: string;
  skipId: boolean;
};

/** Runs route-level structural and authorization validators while routes are built at boot. */
export const validateRoute = (args: RouteArgs, context: RouteValidationContext): void => {
  validateRouteAuthorization(args, context.operationId);
  validateDeferredCreateRoute(args, context);
};
