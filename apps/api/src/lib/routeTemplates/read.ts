/**
 * @atlas
 * @kind constructor
 * @partOf primitive:routeTemplates
 * @uses none
 * @constructs route
 */
import { createRoute } from '@hono/zod-openapi';
import pluralize from 'pluralize';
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

export const readRoute = <const T extends RouteArgs>(args: T & RouteAuthorization) => {
  if (!args.responseSchema) throw new Error('responseSchema is required for read routes');

  const routeArgs = resolveRouteArgs('read', args);
  const singularResourceName = routeArgs.submodel || routeArgs.model;
  const resourceName = routeArgs.many ? pluralize(singularResourceName) : singularResourceName;
  const parentContext = routeArgs.submodel ? ` for a ${routeArgs.model}` : '';

  return createRoute({
    ...routeArgs,
    method: 'get',
    path: buildRoutePath(routeArgs),
    tags: buildTags(routeArgs),
    security: securityForRoute(routeArgs),
    description:
      routeArgs.description ??
      (routeArgs.many
        ? `Retrieves a list of ${resourceName}${parentContext}.`
        : `Retrieves an existing ${resourceName}${parentContext}.`),
    middleware: prepareMiddleware(routeArgs),
    request: buildRequest(routeArgs),
    responses: buildResponses(routeArgs, 200),
  });
};
