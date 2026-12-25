/**
 * @atlas
 * @kind route
 * @partOf feature:billing
 * @uses primitive:routeTemplates, primitive:authz
 */
import { deleteRoute } from '#/lib/routeTemplates';
import { Modules } from '#/modules/modules';

export const billingAccountDeleteRoute = deleteRoute({
  model: Modules.billingAccount,
  permission: 'delete',
});
