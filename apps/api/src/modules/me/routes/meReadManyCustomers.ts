/**
 * @atlas
 * @kind route
 * @partOf feature:users
 * @uses primitive:routeTemplates, feature:customer
 */
import { readRoute } from '#/lib/routeTemplates';
import {
  customerListFilterLens,
  customerRelationshipAsProviderSchema,
  customerRelationshipTags,
} from '#/modules/customerRelationship/schemas/customerRelationshipSchemas';
import { Modules } from '#/modules/modules';
import { OpenApiTags } from '#/modules/openApiTags';

export const meReadManyCustomersRoute = readRoute({
  model: Modules.me,
  submodel: Modules.customer,
  many: true,
  skipId: true,
  paginate: true,
  filterLens: customerListFilterLens,
  responseSchema: customerRelationshipAsProviderSchema,
  permission: 'read',
  tags: [OpenApiTags.me, ...customerRelationshipTags],
});
