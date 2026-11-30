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
import { OpenApiTags } from '#/modules/openApiTags';

export const meReadManyIntegrationFamiliesRoute = readRoute({
  model: Modules.me,
  submodel: Modules.integrationFamily,
  many: true,
  skipId: true,
  paginate: true,
  filterLens: { parent: lensFor('IntegrationFamily') },
  responseSchema: integrationFamilyReadResponseSchema,
  middleware: [validateSubmodelPermission('read')],
  tags: [OpenApiTags.me, OpenApiTags.integration],
});
