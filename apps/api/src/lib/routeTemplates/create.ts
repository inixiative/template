/**
 * @atlas
 * @kind constructor
 * @partOf primitive:routeTemplates
 * @uses none
 * @constructs route
 */
import { createRoute as honoCreateRoute, type RouteConfig } from '@hono/zod-openapi';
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

export const createRoute = <const T extends RouteArgs>(args: T & RouteAuthorization) => {
  const {
    model,
    submodel,
    action,
    description,
    skipId,
    many,
    admin,
    internal,
    tags,
    ...routeArgs
  } = args;

  const resourceName = submodel || model;
  const operationId = buildOperationId({
    action: 'create',
    model,
    submodel,
    many,
    admin,
    internal,
  });
  const routePath = buildRoutePath({ submodel, action, skipId, many, operation: 'create' });
  const routeTags = buildTags({ model, submodel, tags, admin, internal });
  const skipResource = !submodel;
  const skipIdForRequest = skipId || !submodel;

  const route = honoCreateRoute({
    ...routeArgs,
    model,
    submodel,
    many,
    operationId,
    method: 'post',
    path: routePath,
    tags: routeTags,
    security: securityForRoute(args),
    description: description ?? `Creates a new ${resourceName}.`,
    middleware: prepareMiddleware(args, {
      skipId: skipResource,
      operationId,
      route: (): RouteConfig => route,
    }),
    request: buildRequest({ ...args, skipId: skipIdForRequest }),
    responses: buildResponses(args, 201),
  });
  return route;
};
