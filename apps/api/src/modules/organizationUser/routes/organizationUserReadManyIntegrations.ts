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

export const organizationUserReadManyIntegrationsRoute = readRoute({
  model: Modules.organizationUser,
  submodel: Modules.integration,
  many: true,
  paginate: true,
  filterLens: integrationListFilterLens,
  responseSchema: integrationReadResponseSchema,
  submodelPermission: 'read',
});
