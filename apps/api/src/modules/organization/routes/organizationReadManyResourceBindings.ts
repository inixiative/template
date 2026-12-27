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

export const organizationReadManyResourceBindingsRoute = readRoute({
  model: Modules.organization,
  submodel: Modules.resourceBinding,
  many: true,
  selfAuthorized: 'organizationReadManyResourceBindings',
  paginate: true,
  filterLens: resourceBindingListFilterLens,
  responseSchema: ResourceBindingScalarSchema,
  description:
    'Lists ResourceBindings owned by this organization. Anonymous and non-member callers see public bindings only; callers with read access on a binding target (or the organization when targetless) see private bindings too.',
});
