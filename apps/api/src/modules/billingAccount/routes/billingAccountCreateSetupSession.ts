/**
 * @atlas
 * @kind route
 * @partOf feature:billing
 * @uses primitive:routeTemplates, primitive:authz
 */
import { actionRoute } from '#/lib/routeTemplates';
import {
  billingAccountCreateSetupSessionBodySchema,
  billingAccountCreateSetupSessionResponseSchema,
} from '#/modules/billingAccount/schemas/billingAccountSchemas';
import { Modules } from '#/modules/modules';

export const billingAccountCreateSetupSessionRoute = actionRoute({
  model: Modules.billingAccount,
  action: 'createSetupSession',
  permission: 'manage',
  bodySchema: billingAccountCreateSetupSessionBodySchema,
  responseSchema: billingAccountCreateSetupSessionResponseSchema,
});
