/**
 * @atlas
 * @kind utils
 * @partOf primitive:routeTemplates
 * @uses primitive:authz, infrastructure:prisma
 */
import type { RouteConfig } from '@hono/zod-openapi';
import { type AccessorName, isAccessorName } from '@template/db';
import type { RouteArgs } from '#/lib/routeTemplates/types';

export type DeferredCreateAuthorization = {
  model: AccessorName;
  inputTarget: 'json' | 'query';
};

type DeferredCreateRoute =
  | RouteConfig
  | Partial<
      Pick<RouteArgs, 'model' | 'submodel' | 'permission' | 'submodelPermission' | 'bodySchema'>
    >;

export const deferredCreateAuthorization = (
  route: DeferredCreateRoute,
): DeferredCreateAuthorization | null => {
  const args = route as Partial<RouteArgs>;
  const action = args.submodel ? args.submodelPermission : args.permission;
  if (action !== 'create') return null;

  const createdModel = args.submodel ?? args.model;
  if (!createdModel || !isAccessorName(createdModel)) {
    throw new Error(
      `${args.submodel ? 'submodelPermission' : 'permission'} 'create' requires a model accessor (got '${createdModel}')`,
    );
  }

  return {
    model: createdModel,
    inputTarget: args.bodySchema ? 'json' : 'query',
  };
};
