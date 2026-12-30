/**
 * @atlas
 * @kind utils
 * @partOf primitive:routeTemplates
 * @uses primitive:requestContext
 */
import type { LensNarrowing } from '@inixiative/json-rules';
import { castArray } from '@template/shared/utils/castArray';
import type { MiddlewareHandler } from 'hono';
import type { ResolvedRouteArgs } from '#/lib/routeTemplates/types';
import { routeAuthorizationMiddleware } from '#/lib/routeTemplates/utils/routeAuthorizationMiddleware';
import { routeTwoFactorMiddleware } from '#/lib/routeTemplates/utils/routeTwoFactorMiddleware';
import { validateRoute } from '#/lib/routeTemplates/utils/validateRoute';
import { makeForbidMiddleware } from '#/middleware/auth/forbidAuthMiddleware';
import { includeDeletedMiddleware } from '#/middleware/resources/includeDeletedMiddleware';
import { meResourceMiddleware } from '#/middleware/resources/meResourceMiddleware';
import { resourceContextMiddleware } from '#/middleware/resources/resourceContextMiddleware';
import { Modules } from '#/modules/modules';

const filterLensSetter =
  (filterLens: LensNarrowing): MiddlewareHandler =>
  async (c, next) => {
    c.set('filterLens', filterLens);
    await next();
  };

const sourcesLensSetter =
  (sourcesLens: LensNarrowing): MiddlewareHandler =>
  async (c, next) => {
    c.set('sourcesLens', sourcesLens);
    await next();
  };

const routeArgsSetter =
  (routeArgs: ResolvedRouteArgs): MiddlewareHandler =>
  async (c, next) => {
    c.set('routeArgs', routeArgs);
    await next();
  };

export const prepareMiddleware = (routeArgs: ResolvedRouteArgs): MiddlewareHandler[] => {
  validateRoute(routeArgs);
  const {
    model,
    hasId,
    rateLimits = [],
    middleware,
    filterLens,
    sourcesLens,
    includeDeleted = false,
    forbid,
  } = routeArgs;
  const middlewareArray = middleware ? castArray(middleware) : [];
  const forbidMiddleware = forbid ? [makeForbidMiddleware(forbid)] : [];
  const resourceMiddleware = hasId ? [resourceContextMiddleware()] : [];
  const filterMiddleware = filterLens ? [filterLensSetter(filterLens)] : [];
  const sourcesMiddleware = sourcesLens ? [sourcesLensSetter(sourcesLens)] : [];
  const deletedMiddleware = includeDeleted ? [includeDeletedMiddleware()] : [];
  return [
    ...(model === Modules.me ? [meResourceMiddleware] : []),
    routeArgsSetter(routeArgs),
    ...forbidMiddleware,
    ...rateLimits,
    ...deletedMiddleware,
    ...resourceMiddleware,
    ...filterMiddleware,
    ...sourcesMiddleware,
    ...routeAuthorizationMiddleware(routeArgs),
    ...routeTwoFactorMiddleware(routeArgs),
    ...middlewareArray,
  ];
};
