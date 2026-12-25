/**
 * @atlas
 * @kind route
 * @partOf feature:users
 * @uses primitive:routeTemplates, feature:customer
 */
import { readRoute } from '#/lib/routeTemplates';
import {
  customerRelationshipAsCustomerSchema,
  customerRelationshipTags,
  providerListFilterLens,
} from '#/modules/customerRelationship/schemas/customerRelationshipSchemas';
import { Modules } from '#/modules/modules';
import { OpenApiTags } from '#/modules/openApiTags';

export const meReadManyProvidersRoute = readRoute({
  model: Modules.me,
  submodel: Modules.provider,
  many: true,
  skipId: true,
  paginate: true,
  filterLens: providerListFilterLens,
  responseSchema: customerRelationshipAsCustomerSchema,
  permission: 'read',
  tags: [OpenApiTags.me, ...customerRelationshipTags],
});
