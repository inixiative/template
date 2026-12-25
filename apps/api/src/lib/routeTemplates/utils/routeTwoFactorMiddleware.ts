/**
 * @atlas
 * @kind utils
 * @partOf primitive:routeTemplates
 * @uses feature:auth
 */
import type { MiddlewareHandler } from 'hono';
import type { ResolvedRouteArgs } from '#/lib/routeTemplates/types';
import { assertRecentTwoFactor } from '#/lib/twoFactor/assertRecentTwoFactor';
import type { AppEnv } from '#/types/appEnv';

const requireRecentTwoFactorMiddleware: MiddlewareHandler<AppEnv> = async (c, next) => {
  await assertRecentTwoFactor(c);
  await next();
};

export const routeTwoFactorMiddleware = (routeArgs: ResolvedRouteArgs): MiddlewareHandler[] =>
  routeArgs.requireRecentTwoFactor === true ? [requireRecentTwoFactorMiddleware] : [];
