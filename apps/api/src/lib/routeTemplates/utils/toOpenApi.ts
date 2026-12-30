/**
 * @atlas
 * @kind utils
 * @partOf primitive:routeTemplates
 * @uses none
 */
import type { RouteConfig } from '@hono/zod-openapi';
import type { RouteNamespace } from '@template/shared/utils/routeNamespaces';
import { omit } from 'es-toolkit';
import type { ResolvedRouteArgs, RouteForbid } from '#/lib/routeTemplates/types';
import { normalizeRouteOperation } from '#/lib/routeTemplates/utils/buildOperationId';
import {
  AUTHORIZATION_KEYS,
  AUTHORIZATION_OPENAPI_EXTENSIONS,
  type AuthorizationKey,
} from '#/lib/routeTemplates/utils/routeAuthorization';
import { selfAuthorizedRoutes } from '#/modules/selfAuthorizedRoutes';

type BuilderOnlyKey = Exclude<keyof ResolvedRouteArgs, keyof RouteConfig>;
type ForbidKey = keyof RouteForbid;

const FORBID_OPENAPI_EXTENSIONS = {
  tokens: 'x-forbid-tokens',
  jwt: 'x-forbid-jwt',
  spoof: 'x-forbid-spoof',
  batch: 'x-forbid-batch',
} satisfies Record<ForbidKey, `x-forbid-${string}`>;

const FORBID_KEYS = Object.keys(FORBID_OPENAPI_EXTENSIONS) as readonly ForbidKey[];

// why: exhaustive against ResolvedRouteArgs so newly added builder options cannot leak into OpenAPI
const BUILDER_ONLY_MAP = {
  model: true,
  submodel: true,
  action: true,
  params: true,
  query: true,
  responseSchema: true,
  bodySchema: true,
  bodyRequired: true,
  bodyRefinement: true,
  queryRefinement: true,
  paramsRefinement: true,
  sanitizeKeys: true,
  many: true,
  paginate: true,
  admin: true,
  internal: true,
  version: true,
  filterLens: true,
  includeDeleted: true,
  forbid: true,
  rateLimits: true,
  requireRecentTwoFactor: true,
  permission: true,
  submodelPermission: true,
  authenticated: true,
  public: true,
  static: true,
  selfAuthorized: true,
  operation: true,
  hasId: true,
} satisfies Record<BuilderOnlyKey, true>;

const BUILDER_ONLY_KEYS = Object.keys(BUILDER_ONLY_MAP) as readonly BuilderOnlyKey[];

export const toOpenApi = <
  T extends RouteConfig &
    Pick<ResolvedRouteArgs, 'forbid' | 'requireRecentTwoFactor' | AuthorizationKey> &
    Partial<
      Pick<
        ResolvedRouteArgs,
        | 'model'
        | 'submodel'
        | 'action'
        | 'operation'
        | 'many'
        | 'admin'
        | 'internal'
        | 'version'
        | 'static'
      >
    >,
>(
  route: T,
): Omit<T, BuilderOnlyKey> => {
  const extensions: Record<string, unknown> = {};
  if (route.model) extensions['x-module'] = route.model;
  const rawOperation = route.action || route.operation;
  if (rawOperation) extensions['x-operation'] = normalizeRouteOperation(rawOperation);
  if (route.submodel) extensions['x-submodel'] = route.submodel;
  if (route.many === true) extensions['x-many'] = true;
  if (route.static === true) extensions['x-static'] = true;
  let namespace: RouteNamespace | undefined;
  if (route.admin === true) namespace = 'admin';
  else if (route.internal === true) namespace = 'internal';
  if (namespace) {
    extensions['x-namespace'] = namespace;
  } else if (route.model) {
    extensions['x-version'] = route.version ?? 'v1';
  }
  for (const key of FORBID_KEYS) {
    if (route.forbid?.[key]) extensions[FORBID_OPENAPI_EXTENSIONS[key]] = true;
  }
  if (route.requireRecentTwoFactor === true) {
    extensions['x-require-recent-two-factor'] = true;
  }
  for (const key of AUTHORIZATION_KEYS) {
    const value = route[key];
    if (value === undefined) continue;
    if (key === 'public') {
      if (value === true) extensions[AUTHORIZATION_OPENAPI_EXTENSIONS.public] = true;
      continue;
    }
    if (key === 'selfAuthorized') {
      if (
        route.selfAuthorized !== undefined &&
        Object.hasOwn(selfAuthorizedRoutes, route.selfAuthorized)
      ) {
        extensions[AUTHORIZATION_OPENAPI_EXTENSIONS.selfAuthorized] =
          selfAuthorizedRoutes[route.selfAuthorized].category;
      }
      continue;
    }
    extensions[AUTHORIZATION_OPENAPI_EXTENSIONS[key]] = value;
  }
  return {
    ...(omit(route as Record<string, unknown>, BUILDER_ONLY_KEYS) as Omit<T, BuilderOnlyKey>),
    ...extensions,
  };
};
