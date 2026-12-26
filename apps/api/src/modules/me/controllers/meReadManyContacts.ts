/**
 * @atlas
 * @kind controller
 * @partOf feature:users
 * @uses primitive:routeTemplates, infrastructure:prisma, feature:contact
 */

import { db } from '@template/db';
import { paginate } from '#/lib/prisma/paginate';
import { submodelOwnerWhere } from '#/lib/prisma/submodelOwnerWhere';
import { makeController } from '#/lib/utils/makeController';
import { meReadManyContactsRoute } from '#/modules/me/routes/meReadManyContacts';

export const meReadManyContactsController = makeController(
  meReadManyContactsRoute,
  async (c, respond) => {
    const { data, pagination } = await paginate(c, db.contact, {
      where: submodelOwnerWhere(c),
    });
    return respond.ok(data, { pagination });
  },
);
