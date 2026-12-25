/**
 * @atlas
 * @kind route
 * @partOf feature:files
 * @uses primitive:routeTemplates, primitive:authz
 */
import { readRoute } from '#/lib/routeTemplates';
import { artifactDeleteImpactResponseSchema } from '#/modules/artifact/schemas/artifactSchemas';
import { Modules } from '#/modules/modules';

export const artifactDeleteImpactRoute = readRoute({
  model: Modules.artifact,
  action: 'deleteImpact',
  permission: 'delete',
  responseSchema: artifactDeleteImpactResponseSchema,
  description:
    'Pre-delete impact for this artifact (root containers are refused): counts removed permissions and file versions, surviving ResourceBindings pointing at this artifact, and surviving children that would be reparented to their owner root as private.',
});
