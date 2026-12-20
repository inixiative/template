/**
 * @atlas
 * @kind route
 * @partOf feature:tenancy, feature:files
 * @uses primitive:routeTemplates
 */
import { ResourceBindingScalarSchema } from '@template/db';
import { readRoute } from '#/lib/routeTemplates';
import { Modules } from '#/modules/modules';
import { resourceBindingListFilterLens } from '#/modules/resourceBinding/schemas/resourceBindingSchemas';

export const spaceUserReadManyResourceBindingsRoute = readRoute({
  model: Modules.spaceUser,
  submodel: Modules.resourceBinding,
  many: true,
  selfAuthorized: 'spaceUserReadManyResourceBindings',
  paginate: true,
  filterLens: resourceBindingListFilterLens,
  responseSchema: ResourceBindingScalarSchema,
  description: 'Lists ResourceBindings owned by this space member seat that the caller may read.',
});
