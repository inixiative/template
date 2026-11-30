/**
 * @atlas
 * @kind route
 * @partOf feature:integrations
 * @uses primitive:routeTemplates, primitive:authz
 */
import { updateRoute } from '#/lib/routeTemplates';
import { validatePermission } from '#/middleware/validations/validatePermission';
import {
  INTEGRATION_FAMILY_IMMUTABLE_FIELDS,
  integrationFamilyReadResponseSchema,
  integrationFamilyUpdateBodySchema,
} from '#/modules/integrationFamily/schemas/integrationFamilySchemas';
import { Modules } from '#/modules/modules';

export const integrationFamilyUpdateRoute = updateRoute({
  model: Modules.integrationFamily,
  middleware: [validatePermission('manage')],
  bodySchema: integrationFamilyUpdateBodySchema,
  sanitizeKeys: INTEGRATION_FAMILY_IMMUTABLE_FIELDS,
  responseSchema: integrationFamilyReadResponseSchema,
  description: "Renames an integration family; its name is unique among its owner's families.",
});
