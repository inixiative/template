/**
 * @atlas
 * @kind route
 * @partOf feature:integrations
 * @uses primitive:routeTemplates, primitive:authz
 */
import { readRoute } from '#/lib/routeTemplates';
import { validatePermission } from '#/middleware/validations/validatePermission';
import { integrationFamilyReadResponseSchema } from '#/modules/integrationFamily/schemas/integrationFamilySchemas';
import { Modules } from '#/modules/modules';

export const integrationFamilyReadRoute = readRoute({
  model: Modules.integrationFamily,
  middleware: [validatePermission('read')],
  responseSchema: integrationFamilyReadResponseSchema,
  description:
    "Reads an integration family with its integrations and the catalog's products in it (`@inixiative/integrations`).",
});
