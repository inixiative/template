/**
 * @atlas
 * @kind route
 * @partOf feature:project
 * @uses primitive:routeTemplates, primitive:authz
 */
import { deleteImpactResponseSchema } from '#/lib/deleteImpact/deleteImpactSchema';
import { readRoute } from '#/lib/routeTemplates';
import { Modules } from '#/modules/modules';

export const projectDeleteImpactRoute = readRoute({
  model: Modules.project,
  action: 'deleteImpact',
  permission: 'delete',
  responseSchema: deleteImpactResponseSchema,
  description:
    'Pre-delete impact for this project: counts cascaded children, canceled open inquiries, newly degraded rules, and surviving anchored references.',
});
