/**
 * @atlas
 * @kind route
 * @partOf feature:contact
 * @uses primitive:routeTemplates, primitive:authz
 */
import { ContactScalarSchema } from '@template/db';
import { updateRoute } from '#/lib/routeTemplates';
import {
  CONTACT_UPDATE_IMMUTABLE_FIELDS,
  contactUpdateBodySchema,
} from '#/modules/contact/schemas/contactSchemas';
import { Modules } from '#/modules/modules';

export const contactUpdateRoute = updateRoute({
  model: Modules.contact,
  permission: 'manage',
  bodySchema: contactUpdateBodySchema,
  sanitizeKeys: CONTACT_UPDATE_IMMUTABLE_FIELDS,
  responseSchema: ContactScalarSchema,
});
