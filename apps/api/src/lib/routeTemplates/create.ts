/**
 * @atlas
 * @kind constructor
 * @partOf primitive:routeTemplates
 * @uses none
 * @constructs route
 */
import { createRoute as honoCreateRoute } from '@hono/zod-openapi';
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

export const createRoute = <const T extends RouteArgs>(args: T & RouteAuthorization) => {
  const routeArgs = resolveRouteArgs('create', args);
  const resourceName = routeArgs.submodel || routeArgs.model;

  return honoCreateRoute({
    ...routeArgs,
    method: 'post',
    path: buildRoutePath(routeArgs),
    tags: buildTags(routeArgs),
    security: securityForRoute(routeArgs),
    description: routeArgs.description ?? `Creates a new ${resourceName}.`,
    middleware: prepareMiddleware(routeArgs),
    request: buildRequest(routeArgs),
    responses: buildResponses(routeArgs, 201),
  });
};
