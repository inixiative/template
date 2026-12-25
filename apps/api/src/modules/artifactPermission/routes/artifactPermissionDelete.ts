/**
 * @atlas
 * @kind route
 * @partOf feature:files
 * @uses primitive:routeTemplates, primitive:authz
 */
import { deleteRoute } from '#/lib/routeTemplates';
import { Modules } from '#/modules/modules';

export const artifactPermissionDeleteRoute = deleteRoute({
  model: Modules.artifactPermission,
  permission: 'delete',
});
