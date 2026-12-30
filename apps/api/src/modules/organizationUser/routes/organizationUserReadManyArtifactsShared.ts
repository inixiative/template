/**
 * @atlas
 * @kind route
 * @partOf feature:files, feature:tenancy
 * @uses primitive:routeTemplates
 */
import { readRoute } from '#/lib/routeTemplates';
import {
  artifactListFilterLens,
  artifactWithPermissionsSchema,
} from '#/modules/artifact/schemas/artifactSchemas';
import { Modules } from '#/modules/modules';

export const organizationUserReadManyArtifactsSharedRoute = readRoute({
  model: Modules.organizationUser,
  submodel: Modules.artifact,
  action: 'shared',
  many: true,
  permission: 'operate',
  paginate: true,
  filterLens: artifactListFilterLens,
  description: 'Lists active artifacts shared with this organization member seat.',
  responseSchema: artifactWithPermissionsSchema,
});
