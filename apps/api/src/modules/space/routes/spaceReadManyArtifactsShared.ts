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

export const spaceReadManyArtifactsSharedRoute = readRoute({
  model: Modules.space,
  submodel: Modules.artifact,
  action: 'shared',
  many: true,
  permission: 'read',
  paginate: true,
  filterLens: artifactListFilterLens,
  description:
    'Lists active artifacts shared with the space (including via customer relationships).',
  responseSchema: artifactWithPermissionsSchema,
});
