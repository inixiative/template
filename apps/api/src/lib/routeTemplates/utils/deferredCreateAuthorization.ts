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
  isSubmodel: boolean;
};

export const deferredCreateAuthorization = (
  route:
    | RouteConfig
    | (Partial<
        Pick<RouteArgs, 'model' | 'submodel' | 'permission' | 'submodelPermission' | 'bodySchema'>
      > & { operationId?: string }),
): DeferredCreateAuthorization | null => {
  const args = route as Partial<RouteArgs> & { operationId?: string };
  const action = args.submodel ? args.submodelPermission : args.permission;
  if (action !== 'create') return null;

  const createdModel = args.submodel ?? args.model;
  if (!createdModel || !isAccessorName(createdModel)) {
    const prefix = args.operationId ? `${args.operationId}: ` : '';
    throw new Error(
      `${prefix}${args.submodel ? 'submodelPermission' : 'permission'} 'create' requires a model accessor (got '${createdModel}')`,
    );
  }

  return {
    model: createdModel,
    inputTarget: args.bodySchema ? 'json' : 'query',
    isSubmodel: Boolean(args.submodel),
  };
};
