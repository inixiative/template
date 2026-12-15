/**
 * @atlas
 * @kind route
 * @partOf feature:files
 * @uses primitive:routeTemplates, primitive:authz
 */
import { readRoute } from '#/lib/routeTemplates';
import { validatePermission } from '#/middleware/validations/validatePermission';
import {
  fileVersionListFilterLens,
  fileVersionReadResponseSchema,
} from '#/modules/artifact/schemas/fileVersionSchemas';
import { Modules } from '#/modules/modules';

export const artifactReadManyFileVersionsRoute = readRoute({
  model: Modules.artifact,
  submodel: Modules.fileVersion,
  many: true,
  paginate: true,
  filterLens: fileVersionListFilterLens,
  middleware: [validatePermission('read')],
  description:
    'Lists file versions readable by the caller (respecting fromVersion, defaulting to active versions; non-active statuses require operate).',
  responseSchema: fileVersionReadResponseSchema,
});
