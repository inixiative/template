/**
 * @atlas
 * @kind route
 * @partOf feature:billing
 * @uses primitive:routeTemplates, primitive:authz
 */
import { createRoute, polymorphicBodyRefinement } from '#/lib/routeTemplates';
import {
  BILLING_RESOURCE_IMMUTABLE_FIELDS,
  billingResourceCreateBodySchema,
  billingResourceReadResponseSchema,
} from '#/modules/billingResource/schemas/billingResourceSchemas';
import { Modules } from '#/modules/modules';

export const billingResourceCreateRoute = createRoute({
  model: Modules.billingResource,
  skipId: true,
  permission: 'create',
  bodySchema: billingResourceCreateBodySchema,
  bodyRefinement: polymorphicBodyRefinement('BillingResource', 'resourceModel'),
  responseSchema: billingResourceReadResponseSchema,
  sanitizeKeys: BILLING_RESOURCE_IMMUTABLE_FIELDS,
});
