/**
 * @atlas
 * @kind route
 * @partOf feature:project
 * @uses primitive:routeTemplates, primitive:authz
 */
import { lensFor } from '@template/db/lens';
import { readRoute } from '#/lib/routeTemplates';
import { Modules } from '#/modules/modules';
import { projectProjectIntegrationResponseSchema } from '#/modules/project/schemas/projectSchemas';

export const projectReadManyProjectIntegrationsRoute = readRoute({
  model: Modules.project,
  submodel: Modules.projectIntegration,
  many: true,
  paginate: true,
  filterLens: { parent: lensFor('ProjectIntegration') },
  permission: 'readIntegrations',
  responseSchema: projectProjectIntegrationResponseSchema,
  description: 'Lists the integrations linked to a project, each with its name and owner.',
});
