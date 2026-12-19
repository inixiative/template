/**
 * @atlas
 * @kind route
 * @partOf feature:contact
 * @uses primitive:routeTemplates, primitive:authz
 */
import { ContactScalarSchema } from '@template/db';
import { deleteRoute } from '#/lib/routeTemplates';
import { Modules } from '#/modules/modules';

export const contactDeleteRoute = deleteRoute({
  model: Modules.contact,
  permission: 'manage',
  responseSchema: ContactScalarSchema,
});
