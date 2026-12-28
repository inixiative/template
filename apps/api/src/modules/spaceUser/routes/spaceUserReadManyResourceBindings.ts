/**
 * @atlas
 * @kind route
 * @partOf feature:tenancy, feature:files
 * @uses primitive:routeTemplates
 */
import { readRoute } from '#/lib/routeTemplates';
import { Modules } from '#/modules/modules';
import {
  resourceBindingListFilterLens,
  resourceBindingResponseSchema,
} from '#/modules/resourceBinding/schemas/resourceBindingSchemas';

export const spaceUserReadManyResourceBindingsRoute = readRoute({
  model: Modules.spaceUser,
  submodel: Modules.resourceBinding,
  many: true,
  selfAuthorized: 'spaceUserReadManyResourceBindings',
  paginate: true,
  filterLens: resourceBindingListFilterLens,
  responseSchema: resourceBindingResponseSchema,
  description: 'Lists ResourceBindings owned by this space member seat that the caller may read.',
});
