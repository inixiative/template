/**
 * @atlas
 * @kind route
 * @partOf feature:tenancy
 * @uses primitive:routeTemplates, feature:contact
 */

import { lensFor } from '@template/db/lens';
import { readRoute } from '#/lib/routeTemplates';
import { attachSubmodelReadProjection } from '#/middleware/validations/attachSubmodelReadProjection';
import { validateSubmodelPermission } from '#/middleware/validations/validateSubmodelPermission';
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
  middleware: [validateSubmodelPermission('read'), attachSubmodelReadProjection],
});
