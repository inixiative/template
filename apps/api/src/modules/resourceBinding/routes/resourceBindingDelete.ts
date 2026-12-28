/**
 * @atlas
 * @kind route
 * @partOf feature:files
 * @uses primitive:routeTemplates, primitive:authz
 */
import { deleteRoute } from '#/lib/routeTemplates';
import { Modules } from '#/modules/modules';

export const resourceBindingDeleteRoute = deleteRoute({
  model: Modules.resourceBinding,
  permission: 'delete',
  description: 'Soft-deletes a ResourceBinding and compacts remaining order values.',
});
