/**
 * @atlas
 * @kind route
 * @partOf feature:files
 * @uses primitive:routeTemplates, primitive:authz
 */
import { updateRoute } from '#/lib/routeTemplates';
import {
  artifactReadResponseSchema,
  artifactUpdateBodySchema,
} from '#/modules/artifact/schemas/artifactSchemas';
import { Modules } from '#/modules/modules';

export const artifactUpdateRoute = updateRoute({
  model: Modules.artifact,
  description:
    'Updates an artifact (name). Access (readAccess / operateAccess) is controlled per placement.',
  bodySchema: artifactUpdateBodySchema,
  responseSchema: artifactReadResponseSchema,
  permission: 'operate',
});
