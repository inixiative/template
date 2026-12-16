/**
 * @atlas
 * @kind controller
 * @partOf feature:users, feature:files
 * @uses primitive:routeTemplates, infrastructure:prisma
 */
import { paginate } from '#/lib/prisma/paginate';
import { submodelOwnerWhere } from '#/lib/prisma/submodelOwnerWhere';
import { makeController } from '#/lib/utils/makeController';
import { meReadManyResourceBindingsRoute } from '#/modules/me/routes/meReadManyResourceBindings';

export const meReadManyResourceBindingsController = makeController(
  meReadManyResourceBindingsRoute,
  async (c, respond) => {
    const db = c.get('db');
    const { data, pagination } = await paginate(c, db.resourceBinding, {
      where: submodelOwnerWhere(c),
    });
    return respond.ok(data, { pagination });
  },
);
