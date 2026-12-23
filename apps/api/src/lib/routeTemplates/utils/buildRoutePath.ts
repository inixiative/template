/**
 * @atlas
 * @kind utils
 * @partOf primitive:routeTemplates
 * @uses none
 */
import pluralize from 'pluralize';
import type { ResolvedRouteArgs } from '#/lib/routeTemplates/types';

export const buildRoutePath = (
  routeArgs: Pick<ResolvedRouteArgs, 'hasId' | 'submodel' | 'action' | 'many' | 'operation'>,
): string => {
  const { hasId, submodel, action, many = false, operation } = routeArgs;

  const parts: string[] = [''];

  if (hasId) {
    parts.push('{id}');
  }

  if (submodel) {
    parts.push(
      many || operation === 'create' || operation === 'action' ? pluralize(submodel) : submodel,
    );
  }

  if (action) {
    parts.push(action);
  }

  return parts.join('/') || '/';
};
