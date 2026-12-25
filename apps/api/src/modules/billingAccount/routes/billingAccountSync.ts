/**
 * @atlas
 * @kind route
 * @partOf feature:billing
 * @uses primitive:routeTemplates, primitive:authz
 */
import { actionRoute } from '#/lib/routeTemplates';
import { billingAccountReadResponseSchema } from '#/modules/billingAccount/schemas/billingAccountSchemas';
import { Modules } from '#/modules/modules';

export const billingAccountSyncRoute = actionRoute({
  model: Modules.billingAccount,
  action: 'sync',
  permission: 'manage',
  responseSchema: billingAccountReadResponseSchema,
});
