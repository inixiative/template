/**
 * @atlas
 * @kind utils
 * @partOf primitive:routeTemplates
 * @uses none
 */
import type {
  HasId,
  ResolvedRouteArgs,
  RouteArgs,
  RouteOperation,
} from '#/lib/routeTemplates/types';
import { buildOperationId } from '#/lib/routeTemplates/utils/buildOperationId';

export const resolveRouteArgs = <const T extends RouteArgs, const O extends RouteOperation>(
  operation: O,
  args: T,
): ResolvedRouteArgs<T, O> => {
  const { skipId = false, ...rest } = args;
  const { model, submodel, action, many = false, admin = false, internal = false } = rest;

  const operationId = buildOperationId({
    action: action || operation,
    model,
    submodel,
    many,
    admin,
    internal,
  });

  const hasId = (!skipId && (Boolean(submodel) || (!many && operation !== 'create'))) as HasId<
    T,
    O
  >;

  return { ...rest, operation, operationId, hasId } as ResolvedRouteArgs<T, O>;
};
