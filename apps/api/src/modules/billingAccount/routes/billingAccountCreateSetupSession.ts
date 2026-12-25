/**
 * @atlas
 * @kind route
 * @partOf feature:billing
 * @uses primitive:routeTemplates, primitive:authz
 */
import { actionRoute } from '#/lib/routeTemplates';
import {
  billingAccountCreateSetupSessionBodySchema,
  billingSessionResponseSchema,
} from '#/modules/billingAccount/schemas/billingAccountSchemas';
import { Modules } from '#/modules/modules';

export const billingAccountCreateSetupSessionRoute = actionRoute({
  model: Modules.billingAccount,
  action: 'createSetupSession',
  permission: 'manage',
  forbid: { batch: true },
  bodySchema: billingAccountCreateSetupSessionBodySchema,
  responseSchema: billingSessionResponseSchema,
});
