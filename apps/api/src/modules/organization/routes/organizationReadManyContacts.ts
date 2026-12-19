/**
 * @atlas
 * @kind route
 * @partOf feature:tenancy
 * @uses primitive:routeTemplates, feature:contact
 */

import { lensFor } from '@template/db/lens';
import { readRoute } from '#/lib/routeTemplates';
import { attachSubmodelReadProjection } from '#/middleware/validations/attachSubmodelReadProjection';
import { contactPicks } from '#/modules/contact/schemas/contactPicks';
import { contactReadSchema } from '#/modules/contact/schemas/contactReadSchema';
import { Modules } from '#/modules/modules';

export const organizationReadManyContactsRoute = readRoute({
  model: Modules.organization,
  submodel: Modules.contact,
  many: true,
  paginate: true,
  filterLens: {
    parent: lensFor('Contact'),
    root: { picks: contactPicks },
  },
  responseSchema: contactReadSchema,
  submodelPermission: 'read',
  middleware: [attachSubmodelReadProjection],
});
