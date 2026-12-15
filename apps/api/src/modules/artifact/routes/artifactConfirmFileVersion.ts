/**
 * @atlas
 * @kind route
 * @partOf feature:files
 * @uses primitive:routeTemplates, primitive:authz
 */
import { actionRoute } from '#/lib/routeTemplates';
import { validatePermission } from '#/middleware/validations/validatePermission';
import {
  fileVersionConfirmBodySchema,
  fileVersionReadResponseSchema,
} from '#/modules/artifact/schemas/fileVersionSchemas';
import { Modules } from '#/modules/modules';

export const artifactConfirmFileVersionRoute = actionRoute({
  model: Modules.artifact,
  submodel: Modules.fileVersion,
  action: 'confirm',
  forbid: { batch: true },
  middleware: [validatePermission('operate')],
  description:
    'Copies an uploaded object to an immutable key, verifies size and SHA-256, and transitions the FileVersion from pending to active.',
  bodySchema: fileVersionConfirmBodySchema,
  responseSchema: fileVersionReadResponseSchema,
});
