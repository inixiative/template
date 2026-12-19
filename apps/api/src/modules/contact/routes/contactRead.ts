/**
 * @atlas
 * @kind route
 * @partOf feature:contact
 * @uses primitive:routeTemplates, primitive:authz
 */

import { readRoute } from '#/lib/routeTemplates';
import { contactReadSchema } from '#/modules/contact/schemas/contactReadSchema';
import { Modules } from '#/modules/modules';

export const contactReadRoute = readRoute({
  model: Modules.contact,
  permission: 'read',
  responseSchema: contactReadSchema,
});
