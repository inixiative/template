/**
 * @atlas
 * @kind route
 * @partOf feature:integrations
 * @uses primitive:routeTemplates, primitive:authz
 */
import { updateRoute } from '#/lib/routeTemplates';
import {
  INTEGRATION_IMMUTABLE_FIELDS,
  integrationReadResponseSchema,
  integrationUpdateBodySchema,
} from '#/modules/integration/schemas/integrationSchemas';
import { Modules } from '#/modules/modules';

export const integrationUpdateRoute = updateRoute({
  model: Modules.integration,
  permission: 'manage',
  bodySchema: integrationUpdateBodySchema,
  sanitizeKeys: INTEGRATION_IMMUTABLE_FIELDS,
  responseSchema: integrationReadResponseSchema,
});
