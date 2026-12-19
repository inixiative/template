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
import { assertRecentTwoFactor } from '#/lib/twoFactor/assertRecentTwoFactor';
import { makeForbidMiddleware } from '#/middleware/auth/forbidAuthMiddleware';
import { includeDeletedMiddleware } from '#/middleware/resources/includeDeletedMiddleware';
import { meResourceMiddleware } from '#/middleware/resources/meResourceMiddleware';
import { resourceContextMiddleware } from '#/middleware/resources/resourceContextMiddleware';
import { Modules } from '#/modules/modules';
import type { AppEnv } from '#/types/appEnv';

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

const requireRecentTwoFactorMiddleware: MiddlewareHandler<AppEnv> = async (c, next) => {
  await assertRecentTwoFactor(c);
  await next();
};

const recentTwoFactorMiddlewareFor = (
  args: RouteArgs,
  operationId: string,
): MiddlewareHandler[] => {
  if (!('requireRecentTwoFactor' in args)) return [];
  if (args.requireRecentTwoFactor !== true) {
    throw new Error(`${operationId}: requireRecentTwoFactor must be true`);
  }
  if (args.public || args.internal) {
    throw new Error(
      `${operationId}: requireRecentTwoFactor cannot be combined with ${args.public ? 'public' : 'internal'}`,
    );
  }
  if (args.forbid?.jwt) {
    throw new Error(`${operationId}: requireRecentTwoFactor cannot be combined with forbid.jwt`);
  }
  if (!args.forbid?.tokens) {
    throw new Error(`${operationId}: requireRecentTwoFactor requires forbid: { tokens: true }`);
  }
  return [requireRecentTwoFactorMiddleware];
};

export const prepareMiddleware = (
  args: RouteArgs,
  { skipId, operationId, route }: RouteMiddlewareSetup,
): MiddlewareHandler[] => {
  const { model, rateLimits = [], middleware, filterLens, includeDeleted = false, forbid } = args;
  const middlewareArray = middleware ? castArray(middleware) : [];
  const forbidMiddleware = forbid ? [makeForbidMiddleware(forbid)] : [];
  const resourceMiddleware = skipId ? [] : [resourceContextMiddleware()];
  const filterMiddleware = filterLens ? [filterLensSetter(filterLens)] : [];
  const deletedMiddleware = includeDeleted ? [includeDeletedMiddleware()] : [];
  const recentTwoFactorMiddleware = recentTwoFactorMiddlewareFor(args, operationId);
  return [
    ...(model === Modules.me ? [meResourceMiddleware] : []),
    routeConfigSetter(route),
    ...forbidMiddleware,
    ...rateLimits,
    ...deletedMiddleware,
    ...resourceMiddleware,
    ...filterMiddleware,
    ...routeAuthorizationMiddleware(args, operationId),
    ...recentTwoFactorMiddleware,
    ...middlewareArray,
  ];
};
