/**
 * @atlas
 * @kind route
 * @partOf feature:users, feature:files
 * @uses primitive:routeTemplates
 */
import { readRoute } from '#/lib/routeTemplates';
import { Modules } from '#/modules/modules';
import {
  resourceBindingListFilterLens,
  resourceBindingResponseSchema,
} from '#/modules/resourceBinding/schemas/resourceBindingSchemas';

export const userReadManyResourceBindingsRoute = readRoute({
  model: Modules.user,
  submodel: Modules.resourceBinding,
  many: true,
  selfAuthorized: 'userReadManyResourceBindings',
  paginate: true,
  filterLens: resourceBindingListFilterLens,
  responseSchema: resourceBindingResponseSchema,
  description:
    'Lists ResourceBindings owned by this user. Anonymous and non-owner callers see public bindings only; callers with read access on the user see their private bindings too.',
});
