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

export const updateRoute = <const T extends RouteArgs>(args: T & RouteAuthorization) => {
  const routeArgs = resolveRouteArgs('update', args);
  const resourceName = routeArgs.submodel || routeArgs.model;

  return createRoute({
    ...routeArgs,
    method: 'patch',
    path: buildRoutePath(routeArgs),
    tags: buildTags(routeArgs),
    security: securityForRoute(routeArgs),
    description:
      routeArgs.description ??
      (routeArgs.many ? `Updates ${resourceName} rows.` : `Updates an existing ${resourceName}.`),
    middleware: prepareMiddleware(routeArgs),
    request: buildRequest(routeArgs),
    responses: buildResponses(routeArgs, 200),
  });
};
