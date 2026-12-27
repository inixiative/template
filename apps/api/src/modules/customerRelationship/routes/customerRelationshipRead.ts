/**
 * @atlas
 * @kind route
 * @partOf feature:customer
 * @uses primitive:routeTemplates, primitive:authz
 */
import { readRoute } from '#/lib/routeTemplates';
import {
  customerRelationshipReadResponseSchema,
  customerRelationshipTags,
} from '#/modules/customerRelationship/schemas/customerRelationshipSchemas';
import { Modules } from '#/modules/modules';

export const customerRelationshipReadRoute = readRoute({
  model: Modules.customerRelationship,
  permission: 'read',
  responseSchema: customerRelationshipReadResponseSchema,
  tags: [...customerRelationshipTags],
});
