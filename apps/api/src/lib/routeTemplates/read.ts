/**
 * @atlas
 * @kind constructor
 * @partOf primitive:routeTemplates
 * @uses none
 * @constructs route
 */
import { createRoute, type RouteConfig } from '@hono/zod-openapi';
import pluralize from 'pluralize';
import { securityForRoute } from '#/lib/auth/routeSecurity';
import type { RouteArgs, RouteAuthorization } from '#/lib/routeTemplates/types';
import {
  buildOperationId,
  buildRequest,
  buildResponses,
  buildRoutePath,
  buildTags,
  hasIdParam,
  prepareMiddleware,
} from '#/lib/routeTemplates/utils';

export const readRoute = <const T extends RouteArgs>(args: T & RouteAuthorization) => {
  const {
    model,
    submodel,
    action,
    responseSchema,
    description,
    skipId = false,
    many = false,
    admin = false,
    internal = false,
    tags,
  } = args;

  if (!responseSchema) throw new Error('responseSchema is required for read routes');

  const singularResourceName = submodel || model;
  const resourceName = many ? pluralize(singularResourceName) : singularResourceName;
  const parentContext = submodel ? ` for a ${model}` : '';
  const operationId = buildOperationId({
    action: action || 'read',
    model,
    submodel,
    many,
    admin,
    internal,
  });
  const routePath = buildRoutePath({ submodel, action, skipId, many });
  const routeTags = buildTags({ model, submodel, tags, admin, internal });
  const skipResource = !hasIdParam(skipId, submodel, many);

  const route = createRoute({
    ...args,
    operationId,
    method: 'get',
    path: routePath,
    tags: routeTags,
    security: securityForRoute(args),
    description:
      description ??
      (many
        ? `Retrieves a list of ${resourceName}${parentContext}.`
        : `Retrieves an existing ${resourceName}${parentContext}.`),
    middleware: prepareMiddleware(args, {
      skipId: skipResource,
      operationId,
      route: (): RouteConfig => route,
    }),
    request: buildRequest(args),
    responses: buildResponses(args, 200),
  });
  return route;
};
