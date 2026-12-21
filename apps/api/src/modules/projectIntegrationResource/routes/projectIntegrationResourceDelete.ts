/**
 * @atlas
 * @kind route
 * @partOf feature:integrations, feature:project
 * @uses primitive:routeTemplates, primitive:authz
 */
import { deleteRoute } from '#/lib/routeTemplates';
import { Modules } from '#/modules/modules';

export const projectIntegrationResourceDeleteRoute = deleteRoute({
  model: Modules.projectIntegrationResource,
  permission: 'delete',
});
