/**
 * @atlas
 * @kind route
 * @partOf feature:files
 * @uses primitive:routeTemplates, primitive:authz
 */
import { deleteRoute } from '#/lib/routeTemplates';
import { validatePermission } from '#/middleware/validations/validatePermission';
import { Modules } from '#/modules/modules';

export const resourceBindingDeleteRoute = deleteRoute({
  model: Modules.resourceBinding,
  middleware: [validatePermission('delete')],
  description: 'Soft-deletes a ResourceBinding and compacts remaining order values.',
});
