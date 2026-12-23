/**
 * @atlas
 * @kind utils
 * @partOf primitive:routeTemplates
 * @uses none
 */
import type { ResolvedRouteArgs, RouteArgs, RouteOperation } from '#/lib/routeTemplates/types';
import { buildOperationId } from '#/lib/routeTemplates/utils/buildOperationId';

export const resolveRouteArgs = <const T extends RouteArgs, const O extends RouteOperation>(
  operation: O,
  args: T,
): ResolvedRouteArgs<T, O> => {
  const { skipId, ...rest } = args;
  const { submodel, action, many } = rest;
  const operationId = buildOperationId({ ...rest, action: action || operation });
  const hasId = !skipId && (Boolean(submodel) || (!many && operation !== 'create'));

  return { ...rest, operation, operationId, hasId } as ResolvedRouteArgs<T, O>;
};
