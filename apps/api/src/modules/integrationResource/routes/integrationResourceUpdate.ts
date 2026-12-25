/**
 * @atlas
 * @kind route
 * @partOf feature:integrations
 * @uses primitive:routeTemplates, primitive:authz
 */
import { updateRoute } from '#/lib/routeTemplates';
import { integrationResourceReadResponseSchema } from '#/modules/integration/schemas/integrationResourceSchemas';
import { integrationResourceUpdateBodySchema } from '#/modules/integrationResource/schemas/integrationResourceUpdateSchemas';
import { Modules } from '#/modules/modules';

export const integrationResourceUpdateRoute = updateRoute({
  model: Modules.integrationResource,
  permission: 'manage',
  bodySchema: integrationResourceUpdateBodySchema,
  responseSchema: integrationResourceReadResponseSchema,
});
