/**
 * @atlas
 * @kind route
 * @partOf feature:users
 * @uses primitive:routeTemplates, feature:customer
 */
import { lensFor } from '@template/db/lens';
import { readRoute } from '#/lib/routeTemplates';
import { providerFilterSchema } from '#/modules/customerRelationship/schemas/customerRelationshipQuerySchemas';
import {
  customerRelationshipAsCustomerSchema,
  customerRelationshipTags,
} from '#/modules/customerRelationship/schemas/customerRelationshipSchemas';
import { Modules } from '#/modules/modules';
import { OpenApiTags } from '#/modules/openApiTags';

export const meReadManyProvidersRoute = readRoute({
  model: Modules.me,
  permission: 'read',
  submodel: Modules.provider,
  many: true,
  skipId: true,
  paginate: true,
  filterLens: { parent: lensFor('CustomerRelationship') },
  query: providerFilterSchema,
  responseSchema: customerRelationshipAsCustomerSchema,
  tags: [OpenApiTags.me, OpenApiTags.provider, ...customerRelationshipTags],
});
