/**
 * @atlas
 * @kind utils
 * @partOf primitive:routeTemplates
 * @uses primitive:requestContext
 */
import type { RouteConfig } from '@hono/zod-openapi';
import type { LensNarrowing } from '@inixiative/json-rules';
import type { MiddlewareHandler } from 'hono';
import { castArray } from 'lodash-es';
import type { RouteArgs } from '#/lib/routeTemplates/types';
import { routeAuthorizationMiddleware } from '#/lib/routeTemplates/utils/routeAuthorizationMiddleware';
import { routeTwoFactorMiddleware } from '#/lib/routeTemplates/utils/routeTwoFactorMiddleware';
import { validateRoute } from '#/lib/routeTemplates/utils/validateRoute';
import { makeForbidMiddleware } from '#/middleware/auth/forbidAuthMiddleware';
import { includeDeletedMiddleware } from '#/middleware/resources/includeDeletedMiddleware';
import { meResourceMiddleware } from '#/middleware/resources/meResourceMiddleware';
import { resourceContextMiddleware } from '#/middleware/resources/resourceContextMiddleware';
import { Modules } from '#/modules/modules';

type RouteMiddlewareSetup = {
  skipId: boolean;
  operationId: string;
  route: () => RouteConfig;
};

const filterLensSetter =
  (filterLens: LensNarrowing): MiddlewareHandler =>
  async (c, next) => {
    c.set('filterLens', filterLens);
    await next();
  };

const routeConfigSetter =
  (route: () => RouteConfig): MiddlewareHandler =>
  async (c, next) => {
    c.set('routeConfig', route());
    await next();
  };

export const prepareMiddleware = (
  args: RouteArgs,
  { skipId, operationId, route }: RouteMiddlewareSetup,
): MiddlewareHandler[] => {
  validateRoute(args, { operationId, skipId });
  const { model, rateLimits = [], middleware, filterLens, includeDeleted = false, forbid } = args;
  const middlewareArray = middleware ? castArray(middleware) : [];
  const forbidMiddleware = forbid ? [makeForbidMiddleware(forbid)] : [];
  const resourceMiddleware = skipId ? [] : [resourceContextMiddleware()];
  const filterMiddleware = filterLens ? [filterLensSetter(filterLens)] : [];
  const deletedMiddleware = includeDeleted ? [includeDeletedMiddleware()] : [];
  return [
    ...(model === Modules.me ? [meResourceMiddleware] : []),
    routeConfigSetter(route),
    ...forbidMiddleware,
    ...rateLimits,
    ...deletedMiddleware,
    ...resourceMiddleware,
    ...filterMiddleware,
    ...routeAuthorizationMiddleware(args, operationId),
    ...routeTwoFactorMiddleware(args, operationId),
    ...middlewareArray,
  ];
};
