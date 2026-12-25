/**
 * @atlas
 * @kind route
 * @partOf feature:email
 * @uses primitive:routeTemplates, primitive:authz
 */
import { deleteRoute } from '#/lib/routeTemplates';
import { Modules } from '#/modules/modules';

export const emailTemplateDeleteRoute = deleteRoute({
  model: Modules.emailTemplate,
  permission: 'manage',
  description:
    'Tombstones this row; the slug falls back to the tier above, so deleting a tenant row resets it to the inherited email.',
});
