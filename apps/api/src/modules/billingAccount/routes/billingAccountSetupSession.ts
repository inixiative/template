/**
 * @atlas
 * @kind route
 * @partOf feature:billing
 * @uses primitive:routeTemplates, primitive:authz
 */
import { actionRoute } from '#/lib/routeTemplates';
import {
  billingAccountSetupSessionBodySchema,
  billingAccountSetupSessionResponseSchema,
} from '#/modules/billingAccount/schemas/billingAccountSchemas';
import { Modules } from '#/modules/modules';

export const billingAccountSetupSessionRoute = actionRoute({
  model: Modules.billingAccount,
  action: 'setupSession',
  permission: 'manage',
  bodySchema: billingAccountSetupSessionBodySchema,
  responseSchema: billingAccountSetupSessionResponseSchema,
});
