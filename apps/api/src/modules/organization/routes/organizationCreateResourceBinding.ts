/**
 * @atlas
 * @kind route
 * @partOf feature:tenancy, feature:files
 * @uses primitive:routeTemplates, primitive:authz
 */
import { ResourceBindingScalarSchema } from '@template/db';
import { createRoute } from '#/lib/routeTemplates';
import { validateSubmodelPermission } from '#/middleware/validations/validateSubmodelPermission';
import { Modules } from '#/modules/modules';
import {
  RESOURCE_BINDING_CREATE_IMMUTABLE_FIELDS,
  resourceBindingCreateBodySchema,
} from '#/modules/resourceBinding/schemas/resourceBindingSchemas';

export const organizationCreateResourceBindingRoute = createRoute({
  model: Modules.organization,
  submodel: Modules.resourceBinding,
  middleware: [validateSubmodelPermission('create')],
  bodySchema: resourceBindingCreateBodySchema,
  responseSchema: ResourceBindingScalarSchema,
  sanitizeKeys: RESOURCE_BINDING_CREATE_IMMUTABLE_FIELDS,
  description:
    'Creates (or replaces for single-cardinality types) a ResourceBinding on this organization.',
});
