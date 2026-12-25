/**
 * @atlas
 * @kind route
 * @partOf feature:tenancy
 * @uses primitive:routeTemplates, feature:customer
 */
import { readRoute } from '#/lib/routeTemplates';
import {
  customerListFilterLens,
  customerRelationshipAsProviderSchema,
  customerRelationshipTags,
} from '#/modules/customerRelationship/schemas/customerRelationshipSchemas';
import { Modules } from '#/modules/modules';

export const organizationReadManyCustomersRoute = readRoute({
  model: Modules.organization,
  submodel: Modules.customer,
  many: true,
  paginate: true,
  filterLens: customerListFilterLens,
  responseSchema: customerRelationshipAsProviderSchema,
  permission: 'read',
  tags: [...customerRelationshipTags],
});
