/**
 * @atlas
 * @kind route
 * @partOf feature:contact
 * @uses primitive:routeTemplates, primitive:authz
 */
import { ContactScalarSchema } from '@template/db';
import { readRoute } from '#/lib/routeTemplates';
import { Modules } from '#/modules/modules';

export const contactReadRoute = readRoute({
  model: Modules.contact,
  permission: 'read',
  responseSchema: ContactScalarSchema,
});
