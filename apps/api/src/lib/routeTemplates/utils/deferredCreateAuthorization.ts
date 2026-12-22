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
  kind: 'topLevel' | 'submodel';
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
  const inputTarget = args.bodySchema ? 'json' : 'query';

  if (!args.submodel && args.permission === 'create') {
    if (!args.model || !isAccessorName(args.model)) return null;
    return { kind: 'topLevel', model: args.model, inputTarget };
  }

  if (args.submodelPermission === 'create' && args.submodel) {
    if (!isAccessorName(args.submodel)) return null;
    return { kind: 'submodel', model: args.submodel, inputTarget };
  }

  return null;
};
