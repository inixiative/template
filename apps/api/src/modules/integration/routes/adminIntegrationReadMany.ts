/**
 * @atlas
 * @kind route
 * @partOf feature:integrations, superadmin
 * @uses primitive:routeTemplates
 */
import { readRoute } from '#/lib/routeTemplates';
import {
  integrationListFilterLens,
  integrationReadResponseSchema,
} from '#/modules/integration/schemas/integrationSchemas';
import { Modules } from '#/modules/modules';

export const adminIntegrationReadManyRoute = readRoute({
  model: Modules.integration,
  many: true,
  paginate: true,
  skipId: true,
  admin: true,
  filterLens: integrationListFilterLens,
  responseSchema: integrationReadResponseSchema,
});
