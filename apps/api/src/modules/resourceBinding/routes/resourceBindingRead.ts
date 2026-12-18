/**
 * @atlas
 * @kind route
 * @partOf feature:files
 * @uses primitive:routeTemplates, primitive:authz
 */
import { ResourceBindingScalarSchema } from '@template/db';
import { readRoute } from '#/lib/routeTemplates';
import { validatePermission } from '#/middleware/validations/validatePermission';
import { Modules } from '#/modules/modules';

export const resourceBindingReadRoute = readRoute({
  model: Modules.resourceBinding,
  middleware: [validatePermission('read')],
  responseSchema: ResourceBindingScalarSchema,
  description:
    'Reads a ResourceBinding. Public binding types (avatar, logo, banner) are readable anonymously.',
});
