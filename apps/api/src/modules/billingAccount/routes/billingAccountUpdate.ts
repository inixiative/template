/**
 * @atlas
 * @kind route
 * @partOf feature:billing
 * @uses primitive:routeTemplates, primitive:authz
 */
import { updateRoute } from '#/lib/routeTemplates';
import {
  billingAccountReadResponseSchema,
  billingAccountUpdateBodySchema,
} from '#/modules/billingAccount/schemas/billingAccountSchemas';
import { Modules } from '#/modules/modules';

export const billingAccountUpdateRoute = updateRoute({
  model: Modules.billingAccount,
  permission: 'manage',
  forbid: { batch: true },
  bodySchema: billingAccountUpdateBodySchema,
  responseSchema: billingAccountReadResponseSchema,
});
