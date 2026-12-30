/**
 * @atlas
 * @kind route
 * @partOf feature:files
 * @uses primitive:routeTemplates
 */
import { readRoute } from '#/lib/routeTemplates';
import {
  artifactListFilterLens,
  artifactWithPermissionsSchema,
} from '#/modules/artifact/schemas/artifactSchemas';
import { Modules } from '#/modules/modules';
import { OpenApiTags } from '#/modules/openApiTags';

export const meReadManyArtifactsSharedRoute = readRoute({
  model: Modules.me,
  submodel: Modules.artifact,
  action: 'shared',
  many: true,
  skipId: true,
  permission: 'read',
  paginate: true,
  filterLens: artifactListFilterLens,
  description:
    'Lists active artifacts shared with the acting user (including via customer relationships).',
  responseSchema: artifactWithPermissionsSchema,
  tags: [OpenApiTags.me, OpenApiTags.artifact],
});
