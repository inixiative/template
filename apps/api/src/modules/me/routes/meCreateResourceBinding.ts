/**
 * @atlas
 * @kind route
 * @partOf feature:users, feature:files
 * @uses primitive:routeTemplates, primitive:authz
 */
import { ResourceBindingScalarSchema } from '@template/db';
import { createRoute } from '#/lib/routeTemplates';
import { validateSubmodelPermission } from '#/middleware/validations/validateSubmodelPermission';
import { Modules } from '#/modules/modules';
import { OpenApiTags } from '#/modules/openApiTags';
import {
  RESOURCE_BINDING_CREATE_IMMUTABLE_FIELDS,
  resourceBindingCreateBodySchema,
} from '#/modules/resourceBinding/schemas/resourceBindingSchemas';

export const meCreateResourceBindingRoute = createRoute({
  model: Modules.me,
  submodel: Modules.resourceBinding,
  skipId: true,
  middleware: [validateSubmodelPermission('create')],
  bodySchema: resourceBindingCreateBodySchema,
  responseSchema: ResourceBindingScalarSchema,
  sanitizeKeys: RESOURCE_BINDING_CREATE_IMMUTABLE_FIELDS,
  tags: [OpenApiTags.me, OpenApiTags.resourceBinding],
  description:
    'Creates (or replaces for single-cardinality types) a ResourceBinding on the current user.',
});
