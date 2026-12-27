/**
 * @atlas
 * @kind route
 * @partOf feature:files
 * @uses primitive:routeTemplates, primitive:authz
 */
import { ResourceBindingScalarSchema } from '@template/db';
import { readRoute } from '#/lib/routeTemplates';
import { Modules } from '#/modules/modules';

export const resourceBindingReadRoute = readRoute({
  model: Modules.resourceBinding,
  permission: 'read',
  responseSchema: ResourceBindingScalarSchema,
  description:
    'Reads a ResourceBinding. Bindings with readAccess public are readable anonymously; private bindings require read on the target (or owner when targetless).',
});
