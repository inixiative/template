/**
 * @atlas
 * @kind route
 * @partOf feature:integrations
 * @uses primitive:routeTemplates, primitive:authz
 */
import { readRoute } from '#/lib/routeTemplates';
import { integrationFamilyReadResponseSchema } from '#/modules/integrationFamily/schemas/integrationFamilySchemas';
import { Modules } from '#/modules/modules';

export const integrationFamilyReadRoute = readRoute({
  model: Modules.integrationFamily,
  permission: 'read',
  responseSchema: integrationFamilyReadResponseSchema,
});
