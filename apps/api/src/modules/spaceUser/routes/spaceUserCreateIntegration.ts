/**
 * @atlas
 * @kind route
 * @partOf feature:tenancy
 * @uses primitive:routeTemplates, feature:integrations
 */
import { createRoute, permissionsBodyRefinement } from '#/lib/routeTemplates';
import {
  INTEGRATION_IMMUTABLE_FIELDS,
  integrationCreateBodySchema,
  integrationReadResponseSchema,
} from '#/modules/integration/schemas/integrationSchemas';
import { Modules } from '#/modules/modules';

export const spaceUserCreateIntegrationRoute = createRoute({
  model: Modules.spaceUser,
  submodel: Modules.integration,
  bodyRefinement: permissionsBodyRefinement,
  bodySchema: integrationCreateBodySchema,
  responseSchema: integrationReadResponseSchema,
  submodelPermission: 'create',
  sanitizeKeys: INTEGRATION_IMMUTABLE_FIELDS,
});
