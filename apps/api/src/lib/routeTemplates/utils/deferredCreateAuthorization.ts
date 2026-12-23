/**
 * @atlas
 * @kind utils
 * @partOf primitive:routeTemplates
 * @uses primitive:authz, infrastructure:prisma
 */
import type { RouteConfig } from '@hono/zod-openapi';
import { type AccessorName, isAccessorName } from '@template/db';
import type { ResolvedRouteArgs } from '#/lib/routeTemplates/types';

export type DeferredCreateAuthorization = {
  model: AccessorName;
  inputTarget: 'json' | 'query';
  isSubmodel: boolean;
};

export const deferredCreateAuthorization = (
  route: RouteConfig | Partial<ResolvedRouteArgs>,
): DeferredCreateAuthorization | null => {
  const routeArgs = route as Partial<ResolvedRouteArgs>;
  const action = routeArgs.submodel ? routeArgs.submodelPermission : routeArgs.permission;
  if (action !== 'create') return null;

  const createdModel = routeArgs.submodel ?? routeArgs.model;
  if (!createdModel || !isAccessorName(createdModel)) {
    throw new Error(
      `${routeArgs.operationId}: ${routeArgs.submodel ? 'submodelPermission' : 'permission'} 'create' requires a model accessor (got '${createdModel}')`,
    );
  }

  return {
    model: createdModel,
    inputTarget: routeArgs.bodySchema ? 'json' : 'query',
    isSubmodel: Boolean(routeArgs.submodel),
  };
};
