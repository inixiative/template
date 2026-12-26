/**
 * @atlas
 * @kind route
 * @partOf feature:project
 * @uses primitive:routeTemplates, primitive:authz
 */
import { lensFor } from '@template/db/lens';
import { readRoute } from '#/lib/routeTemplates';
import { labelledIntegration } from '#/modules/integration/schemas/integrationSchemas';
import { Modules } from '#/modules/modules';
import { projectIntegrationResponseSchema } from '#/modules/projectIntegration/schemas/projectIntegrationSchemas';

export const projectReadManyProjectIntegrationsRoute = readRoute({
  model: Modules.project,
  submodel: Modules.projectIntegration,
  many: true,
  paginate: true,
  filterLens: {
    parent: lensFor('ProjectIntegration'),
    root: { relations: { integration: labelledIntegration } },
  },
  permission: 'readIntegrations',
  responseSchema: projectIntegrationResponseSchema,
  description: 'Lists the integrations linked to a project, each with its family and owner.',
});
