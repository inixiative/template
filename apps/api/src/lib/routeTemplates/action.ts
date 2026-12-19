/**
 * @atlas
 * @kind constructor
 * @partOf primitive:routeTemplates
 * @uses none
 * @constructs route
 */
import { createRoute, type RouteConfig } from '@hono/zod-openapi';
import { securityForRoute } from '#/lib/auth/routeSecurity';
import type { RouteArgs, RouteAuthorization } from '#/lib/routeTemplates/types';
import {
  buildOperationId,
  buildRequest,
  buildResponses,
  buildRoutePath,
  buildTags,
  prepareMiddleware,
} from '#/lib/routeTemplates/utils';

export const actionRoute = <const T extends RouteArgs>(args: T & RouteAuthorization) => {
  const {
    model,
    submodel,
    action,
    description,
    skipId = false,
    admin = false,
    internal = false,
    tags,
    ...routeArgs
  } = args;

  if (!action) throw new Error('action is required for action routes');

  const resourceName = submodel || model;
  const operationId = buildOperationId({ action, model, submodel, admin, internal });
  const routePath = buildRoutePath({ submodel, action, skipId, operation: 'action' });
  const routeTags = buildTags({ model, submodel, tags, admin, internal });

  const route = createRoute({
    ...routeArgs,
    model,
    submodel,
    operationId,
    method: 'post',
    path: routePath,
    tags: routeTags,
    security: securityForRoute(args),
    description: description ?? `Performs ${action} on a ${resourceName}.`,
    middleware: prepareMiddleware(args, {
      skipId: skipId,
      operationId,
      route: (): RouteConfig => route,
    }),
    request: buildRequest(args),
    responses: buildResponses(args, 200),
  });
  return route;
};
