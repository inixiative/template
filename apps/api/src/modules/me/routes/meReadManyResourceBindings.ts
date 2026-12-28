/**
 * @atlas
 * @kind route
 * @partOf feature:users, feature:files
 * @uses primitive:routeTemplates
 */
import { readRoute } from '#/lib/routeTemplates';
import { Modules } from '#/modules/modules';
import { OpenApiTags } from '#/modules/openApiTags';
import {
  resourceBindingListFilterLens,
  resourceBindingResponseSchema,
} from '#/modules/resourceBinding/schemas/resourceBindingSchemas';

export const meReadManyResourceBindingsRoute = readRoute({
  model: Modules.me,
  submodel: Modules.resourceBinding,
  many: true,
  selfAuthorized: 'meReadManyResourceBindings',
  paginate: true,
  skipId: true,
  filterLens: resourceBindingListFilterLens,
  responseSchema: resourceBindingResponseSchema,
  tags: [OpenApiTags.me, OpenApiTags.resourceBinding],
  description: 'Lists ResourceBindings owned by the current user.',
});
