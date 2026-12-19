/**
 * @atlas
 * @kind controller
 * @partOf feature:contact
 * @uses primitive:routeTemplates
 */
import { contextResource } from '#/lib/context/contextResource';
import { makeError } from '#/lib/errors';
import { projectAdmittedRows } from '#/lib/permissions/projectAdmittedRows';
import { makeController } from '#/lib/utils/makeController';
import { contactReadRoute } from '#/modules/contact/routes/contactRead';

export const contactReadController = makeController(contactReadRoute, async (c, respond) => {
  const contact = contextResource<'contact'>(c);
  const [row] = await projectAdmittedRows(c.get('permix'), 'contact', [contact]);
  if (!row) throw makeError({ status: 403, message: 'Access denied' });
  return respond.ok({ ...row, id: contact.id });
});
