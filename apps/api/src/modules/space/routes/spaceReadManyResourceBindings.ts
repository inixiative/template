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

export const spaceReadManyResourceBindingsRoute = readRoute({
  model: Modules.space,
  submodel: Modules.resourceBinding,
  many: true,
  selfAuthorized: 'spaceReadManyResourceBindings',
  paginate: true,
  filterLens: resourceBindingListFilterLens,
  responseSchema: resourceBindingResponseSchema,
  description:
    'Lists ResourceBindings owned by this space, and those its organization bound to it. Anonymous and non-member callers see public bindings only; callers with read access on the space see private bindings too.',
});
