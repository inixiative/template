/**
 * @atlas
 * @kind route
 * @partOf feature:project
 * @uses primitive:routeTemplates, primitive:authz
 */
import { deleteRoute } from '#/lib/routeTemplates';
import { Modules } from '#/modules/modules';

export const projectIntegrationDeleteRoute = deleteRoute({
  model: Modules.projectIntegration,
  permission: 'delete',
  description: 'Soft-deletes a project-to-integration link.',
});
