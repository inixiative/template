/**
 * @atlas
 * @kind route
 * @partOf feature:credentials
 */
import { deleteRoute } from '#/lib/routeTemplates';
import { Modules } from '#/modules/modules';

export const credentialDeleteRoute = deleteRoute({
  model: Modules.credential,
  permission: 'manage',
});
