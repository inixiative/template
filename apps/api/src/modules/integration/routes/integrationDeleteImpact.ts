/**
 * @atlas
 * @kind route
 * @partOf feature:integrations
 * @uses primitive:routeTemplates, primitive:authz
 */
import { deleteImpactResponseSchema } from '#/lib/deleteImpact/deleteImpactSchema';
import { readRoute } from '#/lib/routeTemplates';
import { Modules } from '#/modules/modules';

export const integrationDeleteImpactRoute = readRoute({
  model: Modules.integration,
  action: 'deleteImpact',
  permission: 'delete',
  responseSchema: deleteImpactResponseSchema,
  description:
    'Pre-delete impact for this integration: counts cascaded resources, project links, tokens, entitlements, webhooks, canceled open inquiries, newly degraded rules, and surviving anchored references.',
});
