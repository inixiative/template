/**
 * @atlas
 * @kind route
 * @partOf feature:tenancy
 * @uses primitive:routeTemplates, feature:customer
 */
import { readRoute } from '#/lib/routeTemplates';
import {
  customerRelationshipAsCustomerSchema,
  customerRelationshipTags,
  providerListFilterLens,
} from '#/modules/customerRelationship/schemas/customerRelationshipSchemas';
import { Modules } from '#/modules/modules';

export const organizationReadManyProvidersRoute = readRoute({
  model: Modules.organization,
  submodel: Modules.provider,
  many: true,
  paginate: true,
  filterLens: providerListFilterLens,
  responseSchema: customerRelationshipAsCustomerSchema,
  permission: 'read',
  tags: [...customerRelationshipTags],
});
