/**
 * @atlas
 * @kind route
 * @partOf feature:project, feature:billing
 * @uses primitive:routeTemplates, primitive:authz, feature:billing
 */
import { readRoute } from '#/lib/routeTemplates';
import { billingAccountResolveResponseSchema } from '#/modules/billingAccount/schemas/billingAccountSchemas';
import { Modules } from '#/modules/modules';

export const projectIntegrationResolveBillingAccountRoute = readRoute({
  model: Modules.projectIntegration,
  submodel: Modules.billingAccount,
  action: 'resolve',
  permission: 'read',
  responseSchema: billingAccountResolveResponseSchema,
  description: 'Resolves the billing account that pays for this projectIntegration.',
});
