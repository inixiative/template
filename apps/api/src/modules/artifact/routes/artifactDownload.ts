/**
 * @atlas
 * @kind route
 * @partOf feature:files
 * @uses primitive:routeTemplates, primitive:authz
 */
import { readRoute } from '#/lib/routeTemplates';
import { validatePermission } from '#/middleware/validations/validatePermission';
import {
  artifactDownloadQuerySchema,
  artifactDownloadResponseSchema,
} from '#/modules/artifact/schemas/fileVersionSchemas';
import { Modules } from '#/modules/modules';

export const artifactDownloadRoute = readRoute({
  model: Modules.artifact,
  action: 'download',
  middleware: [validatePermission('read')],
  description:
    'Returns a short-lived presigned GET URL for a file artifact (authenticated for private/tenant/shared files, or anonymous for public files), enforcing fromVersion and safe Content-Disposition.',
  query: artifactDownloadQuerySchema,
  responseSchema: artifactDownloadResponseSchema,
});
