/**
 * @atlas
 * @kind route
 * @partOf feature:files
 * @uses primitive:routeTemplates, primitive:authz
 */
import { ResourceBindingScalarSchema } from '@template/db';
import { updateRoute } from '#/lib/routeTemplates';
import { Modules } from '#/modules/modules';
import {
  RESOURCE_BINDING_UPDATE_IMMUTABLE_FIELDS,
  resourceBindingUpdateBodySchema,
} from '#/modules/resourceBinding/schemas/resourceBindingSchemas';

export const resourceBindingUpdateRoute = updateRoute({
  model: Modules.resourceBinding,
  permission: 'manage',
  bodySchema: resourceBindingUpdateBodySchema,
  sanitizeKeys: RESOURCE_BINDING_UPDATE_IMMUTABLE_FIELDS,
  responseSchema: ResourceBindingScalarSchema,
  description:
    'Updates a ResourceBinding consumption or retention attributes (order, mediaSettings, conditions, preserveOnRevoke). Connector fields are immutable.',
});
