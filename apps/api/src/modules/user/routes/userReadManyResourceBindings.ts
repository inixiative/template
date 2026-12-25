/**
 * @atlas
 * @kind route
 * @partOf feature:users, feature:files
 * @uses primitive:routeTemplates
 */
import { ResourceBindingScalarSchema } from '@template/db';
import { readRoute } from '#/lib/routeTemplates';
import { Modules } from '#/modules/modules';
import { resourceBindingListFilterLens } from '#/modules/resourceBinding/schemas/resourceBindingSchemas';

export const userReadManyResourceBindingsRoute = readRoute({
  model: Modules.user,
  submodel: Modules.resourceBinding,
  many: true,
  selfAuthorized: 'userReadManyResourceBindings',
  paginate: true,
  filterLens: resourceBindingListFilterLens,
  responseSchema: ResourceBindingScalarSchema,
  description:
    'Lists ResourceBindings owned by this user. Anonymous and non-owner callers see public binding types only (avatar); callers with read access on the user see all bindings.',
});
