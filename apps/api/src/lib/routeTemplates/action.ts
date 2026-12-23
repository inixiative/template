/**
 * @atlas
 * @kind constructor
 * @partOf primitive:routeTemplates
 * @uses none
 * @constructs route
 */
import { createRoute } from '@hono/zod-openapi';
import { securityForRoute } from '#/lib/auth/routeSecurity';
import type { RouteArgs, RouteAuthorization } from '#/lib/routeTemplates/types';
import {
  buildRequest,
  buildResponses,
  buildRoutePath,
  buildTags,
  prepareMiddleware,
  resolveRouteArgs,
} from '#/lib/routeTemplates/utils';

export const actionRoute = <const T extends RouteArgs>(args: T & RouteAuthorization) => {
  if (!args.action) throw new Error('action is required for action routes');

  const routeArgs = resolveRouteArgs('action', args);
  const resourceName = routeArgs.submodel || routeArgs.model;

  return createRoute({
    ...routeArgs,
    method: 'post',
    path: buildRoutePath(routeArgs),
    tags: buildTags(routeArgs),
    security: securityForRoute(routeArgs),
    description: routeArgs.description ?? `Performs ${routeArgs.action} on a ${resourceName}.`,
    middleware: prepareMiddleware(routeArgs),
    request: buildRequest(routeArgs),
    responses: buildResponses(routeArgs, 200),
  });
};
