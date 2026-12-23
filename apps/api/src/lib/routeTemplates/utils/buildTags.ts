/**
 * @atlas
 * @kind utils
 * @partOf primitive:routeTemplates
 * @uses none
 */
import type { ResolvedRouteArgs } from '#/lib/routeTemplates/types';
import { OpenApiTags } from '#/modules/openApiTags';

export const buildTags = ({
  model,
  submodel,
  tags,
  admin,
  internal,
}: ResolvedRouteArgs): string[] => {
  const baseTags = tags ?? [submodel || model];
  const sorted = [...baseTags].sort((a, b) => a.localeCompare(b));
  if (admin) return [OpenApiTags.admin, ...sorted];
  if (internal) return [OpenApiTags.internal, ...sorted];
  return sorted;
};
