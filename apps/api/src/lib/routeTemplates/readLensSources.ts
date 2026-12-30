/**
 * @atlas
 * @kind constructor
 * @constructs route
 * @partOf primitive:routeTemplates
 * @uses none
 */
import type { LensNarrowing } from '@inixiative/json-rules';
import { sourceValuesResponseSchema } from '#/lib/jsonSchema/sourceValuesResponseSchema';
import { readRoute } from '#/lib/routeTemplates/read';
import type { ResolvedRouteArgs, RouteAuthorization } from '#/lib/routeTemplates/types';

export type ListRouteWithFilterLens = Pick<
  ResolvedRouteArgs,
  | 'model'
  | 'submodel'
  | 'admin'
  | 'hasId'
  | 'tags'
  | 'version'
  | 'forbid'
  | 'permission'
  | 'submodelPermission'
  | 'authenticated'
  | 'public'
  | 'selfAuthorized'
  | 'operationId'
> & {
  filterLens: LensNarrowing;
};

const authorizationFromListRoute = (list: ListRouteWithFilterLens): RouteAuthorization => {
  if (list.admin) return { admin: true };
  if (list.submodel && list.submodelPermission) {
    return { submodel: list.submodel, submodelPermission: list.submodelPermission };
  }
  if (list.permission) return { permission: list.permission };
  if (list.authenticated) return { authenticated: true };
  if (list.public) return { public: true };
  throw new Error(
    `readLensSourcesRoute(${list.operationId}): list route uses selfAuthorized or has no reusable route authorization; pass an explicit authorization override`,
  );
};

export type ReadLensSourcesRouteOptions = {
  description?: string;
  authorization?: RouteAuthorization;
};

export const readLensSourcesRoute = (
  list: ListRouteWithFilterLens,
  options?: ReadLensSourcesRouteOptions,
) => {
  if (!list.filterLens) {
    throw new Error(
      `readLensSourcesRoute(${list.operationId}): list route must declare a filterLens`,
    );
  }
  const authorization = options?.authorization ?? authorizationFromListRoute(list);
  const skipId = list.admin ? true : !list.hasId;

  return readRoute({
    model: list.model,
    ...(list.submodel ? { submodel: list.submodel } : {}),
    ...(list.tags ? { tags: list.tags } : {}),
    ...(list.version ? { version: list.version } : {}),
    ...(list.forbid ? { forbid: list.forbid } : {}),
    ...(skipId ? { skipId: true } : {}),
    ...authorization,
    action: 'readLensSources',
    sourcesLens: list.filterLens,
    responseSchema: sourceValuesResponseSchema,
    description:
      options?.description ??
      `Filter source options for ${list.operationId}, scoped to the caller's read permissions.`,
  });
};
