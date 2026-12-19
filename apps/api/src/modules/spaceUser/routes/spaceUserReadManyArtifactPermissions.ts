/**
 * @atlas
 * @kind route
 * @partOf feature:files, feature:tenancy
 * @uses primitive:routeTemplates
 */
import { readRoute } from '#/lib/routeTemplates';
import {
  artifactPermissionListFilterLens,
  artifactPermissionSharedResponseSchema,
} from '#/modules/artifact/schemas/artifactPermissionSchemas';
import { Modules } from '#/modules/modules';

export const spaceUserReadManyArtifactPermissionsRoute = readRoute({
  model: Modules.spaceUser,
  submodel: Modules.artifactPermission,
  many: true,
  selfAuthorized: 'spaceUserReadManyArtifactPermissions',
  paginate: true,
  filterLens: artifactPermissionListFilterLens,
  description:
    'Lists active artifact permissions granted to this space member seat, with each shared artifact inline.',
  responseSchema: artifactPermissionSharedResponseSchema,
});
