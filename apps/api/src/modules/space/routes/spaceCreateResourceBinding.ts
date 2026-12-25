/**
 * @atlas
 * @kind route
 * @partOf feature:tenancy, feature:files
 * @uses primitive:routeTemplates, primitive:authz
 */
import { ResourceBindingScalarSchema } from '@template/db';
import { createRoute } from '#/lib/routeTemplates';
import { Modules } from '#/modules/modules';
import { resourceBindingCreateBodySchema } from '#/modules/resourceBinding/schemas/resourceBindingSchemas';

export const spaceCreateResourceBindingRoute = createRoute({
  model: Modules.space,
  submodel: Modules.resourceBinding,
  submodelPermission: 'create',
  bodySchema: resourceBindingCreateBodySchema,
  responseSchema: ResourceBindingScalarSchema,
  description:
    'Creates (or replaces for single-cardinality types) a ResourceBinding owned by this space.',
});
