/**
 * @atlas
 * @kind route
 * @partOf feature:files
 * @uses primitive:routeTemplates, primitive:authz
 */
import { createRoute } from '#/lib/routeTemplates';
import {
  artifactCreateBodySchema,
  artifactReadResponseSchema,
} from '#/modules/artifact/schemas/artifactSchemas';
import { Modules } from '#/modules/modules';

export const organizationCreateArtifactRoute = createRoute({
  model: Modules.organization,
  submodel: Modules.artifact,
  submodelPermission: 'create',
  description:
    'Creates a folder or file artifact. Inside a container it inherits access by default.',
  bodySchema: artifactCreateBodySchema,
  responseSchema: artifactReadResponseSchema,
});
