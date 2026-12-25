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
    'Lists ResourceBindings owned by this organization. Anonymous and non-member callers see public binding types only (logo, banner); callers with read access on the organization see all bindings.',
});
