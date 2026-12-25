/**
 * @atlas
 * @kind constructor
 * @partOf primitive:routeTemplates
 * @uses none
 * @constructs route
 */
import { createRoute, z } from '@hono/zod-openapi';
import { securityForRoute } from '#/lib/auth/routeSecurity';
import { errorResponses } from '#/lib/routeTemplates/errorResponses';
import type { RouteArgs, RouteAuthorization } from '#/lib/routeTemplates/types';
import {
  buildRequest,
  buildRoutePath,
  buildTags,
  prepareMiddleware,
  resolveRouteArgs,
} from '#/lib/routeTemplates/utils';

/** The ids a delete-many removes, as the request body. */
const deleteManyBodySchema = z.array(z.string().min(1)).min(1);

const deleteManyBody = {
  content: { 'application/json': { schema: deleteManyBodySchema } },
  required: true,
} as const;

export const deleteRoute = <const T extends RouteArgs>(args: T & RouteAuthorization) => {
  const routeArgs = resolveRouteArgs('delete', args);
  const resourceName = routeArgs.submodel || routeArgs.model;
  const request = buildRequest(routeArgs);

  return createRoute({
    ...routeArgs,
    method: 'delete',
    path: buildRoutePath(routeArgs),
    tags: buildTags(routeArgs),
    security: securityForRoute(routeArgs),
    description:
      routeArgs.description ??
      (routeArgs.many
        ? `Deletes ${resourceName} rows by id.`
        : `Deletes an existing ${resourceName}.`),
    middleware: prepareMiddleware(routeArgs),
    request: (routeArgs.many
      ? { ...request, body: deleteManyBody }
      : request) as T['many'] extends true
      ? typeof request & { body: typeof deleteManyBody }
      : typeof request,
    responses: {
      204: { description: 'Success' },
      ...errorResponses,
    },
  });
};
