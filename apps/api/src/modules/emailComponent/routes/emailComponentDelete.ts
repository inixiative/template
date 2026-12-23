/**
 * @atlas
 * @kind route
 * @partOf feature:email
 * @uses primitive:routeTemplates, primitive:authz
 */
import { deleteRoute } from '#/lib/routeTemplates';
import { Modules } from '#/modules/modules';

export const emailComponentDeleteRoute = deleteRoute({
  model: Modules.emailComponent,
  permission: 'manage',
  description:
    'Tombstones this component; templates resolving this slug fall back to the tier above if present, or mark the component missing.',
});
