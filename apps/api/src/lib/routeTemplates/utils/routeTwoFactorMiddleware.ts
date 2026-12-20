/**
 * @atlas
 * @kind utils
 * @partOf primitive:routeTemplates
 * @uses feature:auth
 */
import type { MiddlewareHandler } from 'hono';
import type { RouteArgs } from '#/lib/routeTemplates/types';
import { assertRecentTwoFactor } from '#/lib/twoFactor/assertRecentTwoFactor';
import type { AppEnv } from '#/types/appEnv';

const requireRecentTwoFactorMiddleware: MiddlewareHandler<AppEnv> = async (c, next) => {
  await assertRecentTwoFactor(c);
  await next();
};

export const routeTwoFactorMiddleware = (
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
