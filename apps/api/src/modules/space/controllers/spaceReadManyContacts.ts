/**
 * @atlas
 * @kind controller
 * @partOf feature:tenancy
 */
import { db } from '@template/db';
import { paginate } from '#/lib/prisma/paginate';
import { submodelOwnerWhere } from '#/lib/prisma/submodelOwnerWhere';
import { makeController } from '#/lib/utils/makeController';
import { spaceReadManyContactsRoute } from '#/modules/space/routes/spaceReadManyContacts';

export const spaceReadManyContactsController = makeController(
  spaceReadManyContactsRoute,
  async (c, respond) => {
    const { data, pagination } = await paginate(c, db.contact, {
      where: submodelOwnerWhere(c),
    });
    return respond.ok(data, { pagination });
  },
);
