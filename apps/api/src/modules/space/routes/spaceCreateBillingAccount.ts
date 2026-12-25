/**
 * @atlas
 * @kind route
 * @partOf feature:tenancy, feature:billing
 * @uses primitive:routeTemplates, feature:billing
 */
import { createRoute } from '#/lib/routeTemplates';
import {
  BILLING_ACCOUNT_IMMUTABLE_FIELDS,
  billingAccountCreateBodySchema,
  billingAccountReadResponseSchema,
} from '#/modules/billingAccount/schemas/billingAccountSchemas';
import { Modules } from '#/modules/modules';

export const spaceCreateBillingAccountRoute = createRoute({
  model: Modules.space,
  submodel: Modules.billingAccount,
  submodelPermission: 'create',
  bodySchema: billingAccountCreateBodySchema,
  responseSchema: billingAccountReadResponseSchema,
  sanitizeKeys: BILLING_ACCOUNT_IMMUTABLE_FIELDS,
});
