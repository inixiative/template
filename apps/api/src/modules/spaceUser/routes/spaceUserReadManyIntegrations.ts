/**
 * @atlas
 * @kind route
 * @partOf feature:tenancy
 * @uses primitive:routeTemplates, feature:integrations
 */
import { readRoute } from '#/lib/routeTemplates';
import {
  integrationListFilterLens,
  integrationReadResponseSchema,
} from '#/modules/integration/schemas/integrationSchemas';
import { Modules } from '#/modules/modules';

export const spaceUserReadManyIntegrationsRoute = readRoute({
  model: Modules.spaceUser,
  submodel: Modules.integration,
  many: true,
  paginate: true,
  filterLens: integrationListFilterLens,
  responseSchema: integrationReadResponseSchema,
  submodelPermission: 'read',
});
