/**
 * @atlas
 * @kind validator
 * @partOf primitive:routeTemplates
 * @uses primitive:authz
 */
import type { ResolvedRouteArgs } from '#/lib/routeTemplates/types';
import { validateDeferredCreateRoute } from '#/lib/routeTemplates/utils/validateDeferredCreateRoute';
import { validateRouteAuthorization } from '#/lib/routeTemplates/utils/validateRouteAuthorization';
import { validateRouteTwoFactor } from '#/lib/routeTemplates/utils/validateRouteTwoFactor';

const routeValidators = [
  validateRouteAuthorization,
  validateDeferredCreateRoute,
  validateRouteTwoFactor,
] as const;

/** Runs route-level structural and authorization validators while routes are built at boot. */
export const validateRoute = (routeArgs: ResolvedRouteArgs): void => {
  for (const validate of routeValidators) validate(routeArgs);
};
