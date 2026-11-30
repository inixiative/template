/**
 * @atlas
 * @kind route
 * @partOf feature:integrations
 * @uses primitive:routeTemplates, primitive:authz
 */
import { IntegrationFamilyScalarSchema } from '@template/db';
import { deleteRoute } from '#/lib/routeTemplates';
import { validatePermission } from '#/middleware/validations/validatePermission';
import { Modules } from '#/modules/modules';

export const integrationFamilyDeleteRoute = deleteRoute({
  model: Modules.integrationFamily,
  middleware: [validatePermission('delete')],
  responseSchema: IntegrationFamilyScalarSchema,
  description:
    'Removes an integration family and, through the soft-delete cascade, its integrations.',
});
