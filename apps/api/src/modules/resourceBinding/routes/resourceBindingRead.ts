/**
 * @atlas
 * @kind route
 * @partOf feature:files
 * @uses primitive:routeTemplates, primitive:authz
 */
import { readRoute } from '#/lib/routeTemplates';
import { Modules } from '#/modules/modules';
import { resourceBindingResponseSchema } from '#/modules/resourceBinding/schemas/resourceBindingSchemas';

export const resourceBindingReadRoute = readRoute({
  model: Modules.resourceBinding,
  permission: 'read',
  responseSchema: resourceBindingResponseSchema,
  description:
    'Reads a ResourceBinding. Bindings with readAccess public are readable anonymously; private bindings require read on the target (or owner when targetless).',
});
