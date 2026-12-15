/**
 * @atlas
 * @kind route
 * @partOf feature:files
 * @uses primitive:routeTemplates, primitive:authz
 */
import { createRoute } from '#/lib/routeTemplates';
import { validateSubmodelPermission } from '#/middleware/validations/validateSubmodelPermission';

import {
  artifactCreateBodySchema,
  artifactReadResponseSchema,
} from '#/modules/artifact/schemas/artifactSchemas';
import { Modules } from '#/modules/modules';
import { OpenApiTags } from '#/modules/openApiTags';

export const meCreateArtifactRoute = createRoute({
  model: Modules.me,
  submodel: Modules.artifact,
  skipId: true,
  middleware: [validateSubmodelPermission('create')],
  description:
    'Creates a folder or file artifact. Inside a container it inherits access by default.',
  bodySchema: artifactCreateBodySchema,
  responseSchema: artifactReadResponseSchema,
  tags: [OpenApiTags.me, OpenApiTags.artifact],
});
