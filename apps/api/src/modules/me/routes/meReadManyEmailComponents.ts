/**
 * @atlas
 * @kind route
 * @partOf feature:email
 * @uses primitive:routeTemplates
 */
import { lensFor } from '@template/db/lens';
import { readRoute } from '#/lib/routeTemplates';
import { emailComponentLibraryRowSchema } from '#/modules/emailComponent/schemas/emailComponentRead.schema';
import { Modules } from '#/modules/modules';
import { OpenApiTags } from '#/modules/openApiTags';

export const meReadManyEmailComponentsRoute = readRoute({
  model: Modules.me,
  submodel: Modules.emailComponent,
  submodelPermission: 'read',
  many: true,
  paginate: true,
  filterLens: { parent: lensFor('EmailComponent') },
  responseSchema: emailComponentLibraryRowSchema,
  description:
    'The email components you can embed: your own rows and the rows inherited from the default tier, each tagged own or inherited.',
  skipId: true,
  tags: [OpenApiTags.me, OpenApiTags.emailComponent],
});
