/**
 * @atlas
 * @kind validator
 * @partOf primitive:routeTemplates
 * @uses feature:auth
 */
import type { ResolvedRouteArgs } from '#/lib/routeTemplates/types';

export const validateRouteTwoFactor = (routeArgs: ResolvedRouteArgs): void => {
  if (!('requireRecentTwoFactor' in routeArgs)) return;
  if (routeArgs.requireRecentTwoFactor !== true) {
    throw new Error(`${routeArgs.operationId}: requireRecentTwoFactor must be true`);
  }
  if (routeArgs.public || routeArgs.internal) {
    throw new Error(
      `${routeArgs.operationId}: requireRecentTwoFactor cannot be combined with ${routeArgs.public ? 'public' : 'internal'}`,
    );
  }
  if (routeArgs.forbid?.jwt) {
    throw new Error(
      `${routeArgs.operationId}: requireRecentTwoFactor cannot be combined with forbid.jwt`,
    );
  }
  if (!routeArgs.forbid?.tokens) {
    throw new Error(
      `${routeArgs.operationId}: requireRecentTwoFactor requires forbid: { tokens: true }`,
    );
  }
};
