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
  kind: 'root' | 'submodel';
  model: AccessorName;
  inputTarget: 'json' | 'query' | 'none';
  many: boolean;
};

type DeferredCreateRouteInput =
  | RouteConfig
  | Partial<
      Pick<
        RouteArgs,
        'model' | 'submodel' | 'permission' | 'submodelPermission' | 'bodySchema' | 'query' | 'many'
      >
    >;

const deferredInputTarget = (
  args: Partial<Pick<RouteArgs, 'bodySchema' | 'query'>>,
): DeferredCreateAuthorization['inputTarget'] => {
  if (args.bodySchema) return 'json';
  if (args.query) return 'query';
  return 'none';
};

export const deferredCreateAuthorization = (
  input: DeferredCreateRouteInput,
): DeferredCreateAuthorization | null => {
  const args = input as Partial<RouteArgs>;
  if (!args.submodel && args.permission === 'create') {
    if (!args.model || !isAccessorName(args.model)) return null;
    const inputTarget = deferredInputTarget(args);
    return {
      kind: 'root',
      model: args.model,
      inputTarget,
      many: inputTarget === 'json' && args.many === true,
    };
  }

  if (args.submodelPermission === 'create' && args.submodel && (args.bodySchema || args.query)) {
    if (!isAccessorName(args.submodel)) return null;
    const inputTarget = args.bodySchema ? 'json' : 'query';
    return {
      kind: 'submodel',
      model: args.submodel,
      inputTarget,
      many: inputTarget === 'json' && args.many === true,
    };
  }

  return null;
};
