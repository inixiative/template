/**
 * @atlas
 * @kind route
 * @partOf feature:files
 * @uses primitive:routeTemplates, primitive:authz
 */
import { readRoute } from '#/lib/routeTemplates';
import { validatePermission } from '#/middleware/validations/validatePermission';
import {
  fileDownloadQuerySchema,
  fileDownloadResponseSchema,
} from '#/modules/fileVersion/schemas/fileVersionSchemas';
import { Modules } from '#/modules/modules';

export const fileVersionDownloadRoute = readRoute({
  model: Modules.fileVersion,
  action: 'download',
  middleware: [validatePermission('read')],
  description:
    'Returns a short-lived presigned GET URL for a specific active FileVersion (authenticated for private/tenant/shared files, or anonymous for public files), enforcing fromVersion and safe Content-Disposition.',
  query: fileDownloadQuerySchema,
  responseSchema: fileDownloadResponseSchema,
});
