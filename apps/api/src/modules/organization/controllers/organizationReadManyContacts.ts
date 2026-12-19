/**
 * @atlas
 * @kind controller
 * @partOf feature:tenancy
 */
import { paginate, paginateProjected } from '#/lib/prisma/paginate';
import { submodelOwnerWhere } from '#/lib/prisma/submodelOwnerWhere';
import { makeController } from '#/lib/utils/makeController';
import { organizationReadManyContactsRoute } from '#/modules/organization/routes/organizationReadManyContacts';

export const organizationReadManyContactsController = makeController(
  organizationReadManyContactsRoute,
  async (c, respond) => {
    const db = c.get('db');
    const options = { where: submodelOwnerWhere(c) };
    const project = c.get('projectRows');
    const { data, pagination } = project
      ? await paginateProjected(c, db.contact, options, project)
      : await paginate(c, db.contact, options);
    return respond.ok(data, { pagination });
  },
);
