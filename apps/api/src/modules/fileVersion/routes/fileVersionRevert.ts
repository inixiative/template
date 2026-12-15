/**
 * @atlas
 * @kind route
 * @partOf feature:files
 * @uses primitive:routeTemplates, primitive:authz
 */
import { actionRoute } from '#/lib/routeTemplates';
import { validatePermission } from '#/middleware/validations/validatePermission';
import {
  fileVersionReadResponseSchema,
  fileVersionRevertBodySchema,
} from '#/modules/fileVersion/schemas/fileVersionSchemas';
import { Modules } from '#/modules/modules';

export const fileVersionRevertRoute = actionRoute({
  model: Modules.fileVersion,
  action: 'revert',
  middleware: [validatePermission('operate')],
  description:
    'Creates a new active FileVersion reusing the immutable object key of this active version when readable by the caller.',
  bodySchema: fileVersionRevertBodySchema,
  bodyRequired: false,
  responseSchema: fileVersionReadResponseSchema,
});
