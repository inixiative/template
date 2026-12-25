/**
 * @atlas
 * @kind route
 * @partOf feature:users, feature:files
 * @uses primitive:routeTemplates, primitive:authz
 */
import { ResourceBindingScalarSchema } from '@template/db';
import { createRoute } from '#/lib/routeTemplates';
import { Modules } from '#/modules/modules';
import { OpenApiTags } from '#/modules/openApiTags';
import { resourceBindingCreateBodySchema } from '#/modules/resourceBinding/schemas/resourceBindingSchemas';

export const meCreateResourceBindingRoute = createRoute({
  model: Modules.me,
  submodel: Modules.resourceBinding,
  skipId: true,
  submodelPermission: 'create',
  bodySchema: resourceBindingCreateBodySchema,
  responseSchema: ResourceBindingScalarSchema,
  tags: [OpenApiTags.me, OpenApiTags.resourceBinding],
  description:
    'Creates (or replaces for single-cardinality types) a ResourceBinding owned by the current user.',
});
