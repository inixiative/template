/**
 * @atlas
 * @kind route
 * @partOf feature:files
 * @uses primitive:routeTemplates, primitive:authz
 */
import { createRoute } from '#/lib/routeTemplates';
import { validatePermission } from '#/middleware/validations/validatePermission';
import {
  fileVersionCreateBodySchema,
  fileVersionCreateResponseSchema,
} from '#/modules/fileVersion/schemas/fileVersionSchemas';
import { Modules } from '#/modules/modules';

export const artifactCreateFileVersionRoute = createRoute({
  model: Modules.artifact,
  submodel: Modules.fileVersion,
  forbid: { batch: true },
  middleware: [validatePermission('operate')],
  description:
    'Allocates the next pending FileVersion on a file artifact and returns a short-lived presigned POST targeting the user bucket.',
  bodySchema: fileVersionCreateBodySchema,
  responseSchema: fileVersionCreateResponseSchema,
});
