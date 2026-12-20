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

export const organizationUserReadManyResourceBindingsRoute = readRoute({
  model: Modules.organizationUser,
  submodel: Modules.resourceBinding,
  many: true,
  selfAuthorized: 'organizationUserReadManyResourceBindings',
  paginate: true,
  filterLens: resourceBindingListFilterLens,
  responseSchema: ResourceBindingScalarSchema,
  description:
    'Lists ResourceBindings owned by this organization member seat that the caller may read.',
});
