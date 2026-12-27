/**
 * @atlas
 * @kind route
 * @partOf feature:project
 * @uses primitive:routeTemplates, primitive:authz
 */
import { readRoute } from '#/lib/routeTemplates';
import { Modules } from '#/modules/modules';
import { projectIntegrationResponseSchema } from '#/modules/projectIntegration/schemas/projectIntegrationSchemas';

export const projectIntegrationReadRoute = readRoute({
  model: Modules.projectIntegration,
  permission: 'read',
  responseSchema: projectIntegrationResponseSchema,
});
