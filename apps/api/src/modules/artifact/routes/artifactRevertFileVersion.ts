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
} from '#/modules/artifact/schemas/fileVersionSchemas';
import { Modules } from '#/modules/modules';

export const artifactRevertFileVersionRoute = actionRoute({
  model: Modules.artifact,
  submodel: Modules.fileVersion,
  action: 'revert',
  middleware: [validatePermission('operate')],
  description:
    'Creates a new active FileVersion reusing the immutable object key of a prior active version readable by the caller.',
  bodySchema: fileVersionRevertBodySchema,
  responseSchema: fileVersionReadResponseSchema,
});
