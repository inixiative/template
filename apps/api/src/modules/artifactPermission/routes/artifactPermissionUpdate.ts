/**
 * @atlas
 * @kind route
 * @partOf feature:files
 * @uses primitive:routeTemplates, primitive:authz
 */
import { updateRoute } from '#/lib/routeTemplates';
import {
  artifactPermissionReadResponseSchema,
  artifactPermissionUpdateBodySchema,
} from '#/modules/artifact/schemas/artifactPermissionSchemas';
import { Modules } from '#/modules/modules';

export const artifactPermissionUpdateRoute = updateRoute({
  model: Modules.artifactPermission,
  bodySchema: artifactPermissionUpdateBodySchema,
  responseSchema: artifactPermissionReadResponseSchema,
  permission: 'manage',
});
