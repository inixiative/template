/**
 * @atlas
 * @kind route
 * @partOf feature:files
 * @uses primitive:routeTemplates, primitive:authz
 */
import { readRoute } from '#/lib/routeTemplates';
import {
  fileDownloadQuerySchema,
  fileDownloadResponseSchema,
} from '#/modules/fileVersion/schemas/fileVersionSchemas';
import { Modules } from '#/modules/modules';

export const resourceBindingDownloadRoute = readRoute({
  model: Modules.resourceBinding,
  action: 'download',
  permission: 'read',
  description:
    'Returns a short-lived presigned GET URL for the latest active version of the file artifact bound by this ResourceBinding.',
  query: fileDownloadQuerySchema,
  responseSchema: fileDownloadResponseSchema,
});
