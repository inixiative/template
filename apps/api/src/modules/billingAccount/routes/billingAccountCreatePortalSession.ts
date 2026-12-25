/**
 * @atlas
 * @kind route
 * @partOf feature:billing
 * @uses primitive:routeTemplates, primitive:authz
 */
import { actionRoute } from '#/lib/routeTemplates';
import {
  billingAccountCreatePortalSessionBodySchema,
  billingAccountCreatePortalSessionResponseSchema,
} from '#/modules/billingAccount/schemas/billingAccountSchemas';
import { Modules } from '#/modules/modules';

export const billingAccountCreatePortalSessionRoute = actionRoute({
  model: Modules.billingAccount,
  action: 'createPortalSession',
  permission: 'manage',
  bodySchema: billingAccountCreatePortalSessionBodySchema,
  responseSchema: billingAccountCreatePortalSessionResponseSchema,
});
