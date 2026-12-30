/**
 * @atlas
 * @kind route
 * @partOf feature:tenancy, feature:email
 * @uses primitive:routeTemplates
 */
import { lensFor } from '@template/db/lens';
import { readRoute } from '#/lib/routeTemplates';
import { emailComponentReadResponseSchema } from '#/modules/emailComponent/schemas/emailComponentRead.schema';
import { Modules } from '#/modules/modules';

export const organizationUserReadManyEmailComponentsRoute = readRoute({
  model: Modules.organizationUser,
  submodel: Modules.emailComponent,
  submodelPermission: 'read',
  many: true,
  paginate: true,
  filterLens: { parent: lensFor('EmailComponent') },
  responseSchema: emailComponentReadResponseSchema,
  description:
    'The email components this organization member can embed: their own rows and the rows inherited from the user chain above.',
});
