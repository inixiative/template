/**
 * @atlas
 * @kind route
 * @partOf feature:users
 * @uses primitive:routeTemplates, feature:integrations
 */
import { readRoute } from '#/lib/routeTemplates';
import {
  integrationListFilterLens,
  integrationReadResponseSchema,
} from '#/modules/integration/schemas/integrationSchemas';
import { Modules } from '#/modules/modules';
import { OpenApiTags } from '#/modules/openApiTags';

export const meReadManyIntegrationsRoute = readRoute({
  model: Modules.me,
  submodelPermission: 'read',
  submodel: Modules.integration,
  many: true,
  skipId: true,
  paginate: true,
  filterLens: integrationListFilterLens,
  responseSchema: integrationReadResponseSchema,
  tags: [OpenApiTags.me, OpenApiTags.integration],
});
