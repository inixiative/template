/**
 * @atlas
 * @kind route
 * @partOf feature:integrations
 * @uses primitive:routeTemplates, primitive:authz
 */
import { IntegrationFamilyScalarSchema } from '@template/db';
import { deleteRoute } from '#/lib/routeTemplates';
import { Modules } from '#/modules/modules';

export const integrationFamilyDeleteRoute = deleteRoute({
  model: Modules.integrationFamily,
  permission: 'delete',
  responseSchema: IntegrationFamilyScalarSchema,
  description:
    'Removes an integration family and, through the soft-delete cascade, its integrations.',
});
