/**
 * @atlas
 * @kind route
 * @partOf feature:setting
 * @uses primitive:routeTemplates, primitive:authz
 */
import { deleteRoute } from '#/lib/routeTemplates';
import { Modules } from '#/modules/modules';

export const settingDeleteRoute = deleteRoute({
  model: Modules.setting,
  permission: 'manage',
  description:
    'Soft-deletes a stored setting row, resetting the setting to its code-defined default.',
});
