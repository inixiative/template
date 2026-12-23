/**
 * @atlas
 * @kind route
 * @partOf feature:segment
 * @uses primitive:routeTemplates, primitive:authz
 */
import { deleteImpactResponseSchema } from '#/lib/deleteImpact/deleteImpactSchema';
import { readRoute } from '#/lib/routeTemplates';
import { Modules } from '#/modules/modules';

export const segmentDeleteImpactRoute = readRoute({
  model: Modules.segment,
  action: 'deleteImpact',
  permission: 'manage',
  responseSchema: deleteImpactResponseSchema,
  description:
    'Pre-delete impact for this segment: counts removed memberships, newly degraded rules (segments, emails, entitlements), and surviving references; an affected email component represents templates embedding it.',
});
