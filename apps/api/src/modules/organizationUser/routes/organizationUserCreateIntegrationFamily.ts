/**
 * @atlas
 * @kind route
 * @partOf feature:tenancy
 * @uses primitive:routeTemplates, feature:integrations
 */
import { createRoute } from '#/lib/routeTemplates';
import { validateSubmodelPermission } from '#/middleware/validations/validateSubmodelPermission';
import {
  INTEGRATION_FAMILY_IMMUTABLE_FIELDS,
  integrationFamilyCreateBodySchema,
  integrationFamilyReadResponseSchema,
} from '#/modules/integrationFamily/schemas/integrationFamilySchemas';
import { Modules } from '#/modules/modules';

export const organizationUserCreateIntegrationFamilyRoute = createRoute({
  model: Modules.organizationUser,
  submodel: Modules.integrationFamily,
  bodySchema: integrationFamilyCreateBodySchema,
  responseSchema: integrationFamilyReadResponseSchema,
  middleware: [validateSubmodelPermission('create')],
  sanitizeKeys: INTEGRATION_FAMILY_IMMUTABLE_FIELDS,
  description:
    'Sets up an integration family (the shared access of one vendor) for this owner. An owner may hold several of one key.',
});
