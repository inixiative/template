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

export const organizationCreateResourceBindingRoute = createRoute({
  model: Modules.organization,
  submodel: Modules.resourceBinding,
  submodelPermission: 'create',
  bodySchema: resourceBindingCreateBodySchema,
  responseSchema: ResourceBindingScalarSchema,
  description:
    'Creates (or replaces for single-cardinality types) a ResourceBinding owned by this organization.',
});
