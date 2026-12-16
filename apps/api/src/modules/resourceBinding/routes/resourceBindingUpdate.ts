/**
 * @atlas
 * @kind route
 * @partOf feature:files
 * @uses primitive:routeTemplates, primitive:authz
 */
import { ResourceBindingScalarSchema } from '@template/db';
import { updateRoute } from '#/lib/routeTemplates';
import { validatePermission } from '#/middleware/validations/validatePermission';
import { Modules } from '#/modules/modules';
import {
  RESOURCE_BINDING_UPDATE_IMMUTABLE_FIELDS,
  resourceBindingUpdateBodySchema,
} from '#/modules/resourceBinding/schemas/resourceBindingSchemas';

export const resourceBindingUpdateRoute = updateRoute({
  model: Modules.resourceBinding,
  middleware: [validatePermission('manage')],
  bodySchema: resourceBindingUpdateBodySchema,
  sanitizeKeys: RESOURCE_BINDING_UPDATE_IMMUTABLE_FIELDS,
  responseSchema: ResourceBindingScalarSchema,
  description: 'Updates a ResourceBinding source, order, media, or conditions.',
});
