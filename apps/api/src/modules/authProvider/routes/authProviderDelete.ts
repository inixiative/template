/**
 * @atlas
 * @kind route
 * @partOf feature:auth
 * @uses primitive:routeTemplates
 */
import { deleteRoute } from '#/lib/routeTemplates';
import { Modules } from '#/modules/modules';

export const authProviderDeleteRoute = deleteRoute({
  model: Modules.authProvider,
  permission: 'own',
});
