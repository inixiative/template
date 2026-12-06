/**
 * @atlas
 * @kind route
 * @partOf feature:tenancy
 * @uses primitive:routeTemplates, primitive:authz, feature:integrations
 */
import { lensFor } from '@template/db/lens';
import { readRoute } from '#/lib/routeTemplates';
import { validateSubmodelPermission } from '#/middleware/validations/validateSubmodelPermission';
import { integrationFamilyReadResponseSchema } from '#/modules/integrationFamily/schemas/integrationFamilySchemas';
import { Modules } from '#/modules/modules';

export const organizationReadManyIntegrationFamiliesRoute = readRoute({
  model: Modules.organization,
  submodel: Modules.integrationFamily,
  many: true,
  paginate: true,
  filterLens: { parent: lensFor('IntegrationFamily') },
  responseSchema: integrationFamilyReadResponseSchema,
  middleware: [validateSubmodelPermission('read')],
});
