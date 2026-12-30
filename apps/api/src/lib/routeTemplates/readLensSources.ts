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
import { OpenApiTags } from '#/modules/openApiTags';

export type ListRouteWithFilterLens = Pick<
  ResolvedRouteArgs,
  | 'model'
  | 'submodel'
  | 'admin'
  | 'internal'
  | 'hasId'
  | 'tags'
  | 'version'
  | 'forbid'
  | 'requireRecentTwoFactor'
  | 'permission'
  | 'submodelPermission'
  | 'authenticated'
  | 'public'
  | 'selfAuthorized'
  | 'operationId'
> & {
  filterLens: LensNarrowing;
};

const stripPrefixTags = (tags: string[] | undefined): string[] | undefined => {
  if (!tags) return undefined;
  const filtered = tags.filter((tag) => tag !== OpenApiTags.admin && tag !== OpenApiTags.internal);
  return filtered.length ? filtered : undefined;
};

const authorizationFromListRoute = (list: ListRouteWithFilterLens): RouteAuthorization => {
  if (list.internal) return { internal: true };
  if (list.public) return { public: true };

  const twoFactor = list.requireRecentTwoFactor
    ? {
        requireRecentTwoFactor: true as const,
        forbid: { ...list.forbid, tokens: true as const, jwt: false as const },
      }
    : {};

  if (list.admin) return { admin: true, ...twoFactor };
  if (list.submodel && list.submodelPermission) {
    return { submodel: list.submodel, submodelPermission: list.submodelPermission, ...twoFactor };
  }
  if (list.permission) return { permission: list.permission, ...twoFactor };
  if (list.authenticated) return { authenticated: true, ...twoFactor };
  throw new Error(
    `readLensSourcesRoute(${list.operationId}): list route uses selfAuthorized or has no reusable route authorization`,
  );
};

export const readLensSourcesRoute = (list: ListRouteWithFilterLens) => {
  const authorization = authorizationFromListRoute(list);
  const tags = stripPrefixTags(list.tags);
  const skipId = !list.hasId;

  return readRoute({
    model: list.model,
    ...(list.submodel ? { submodel: list.submodel } : {}),
    ...(tags ? { tags } : {}),
    ...(list.version ? { version: list.version } : {}),
    ...(list.forbid ? { forbid: list.forbid } : {}),
    ...(skipId ? { skipId: true } : {}),
    ...authorization,
    action: 'readLensSources',
    sourcesLens: list.filterLens,
    responseSchema: sourceValuesResponseSchema,
    description: `Filter source options for ${list.operationId}, scoped to the caller's read permissions.`,
  });
};
