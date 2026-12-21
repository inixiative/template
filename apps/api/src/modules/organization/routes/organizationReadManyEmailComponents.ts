/**
 * @atlas
 * @kind route
 * @partOf feature:tenancy, feature:email
 * @uses primitive:routeTemplates
 */
import { lensFor } from '@template/db/lens';
import { readRoute } from '#/lib/routeTemplates';
import { emailComponentLibraryRowSchema } from '#/modules/emailComponent/schemas/emailComponentRead.schema';
import { Modules } from '#/modules/modules';

export const organizationReadManyEmailComponentsRoute = readRoute({
  model: Modules.organization,
  submodel: Modules.emailComponent,
  submodelPermission: 'read',
  many: true,
  paginate: true,
  filterLens: { parent: lensFor('EmailComponent') },
  responseSchema: emailComponentLibraryRowSchema,
  description:
    'The email components this organization can embed: its own rows and the rows it inherits from the tiers above, each tagged own or inherited.',
});
