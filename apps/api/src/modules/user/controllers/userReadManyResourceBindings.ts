/**
 * @atlas
 * @kind controller
 * @partOf feature:users, feature:files
 * @uses primitive:routeTemplates, infrastructure:prisma
 */
import { paginate } from '#/lib/prisma/paginate';
import { makeController } from '#/lib/utils/makeController';
import { accessibleResourceBindingsWhere } from '#/modules/resourceBinding/queries/accessibleResourceBindingsWhere';
import { userReadManyResourceBindingsRoute } from '#/modules/user/routes/userReadManyResourceBindings';

export const userReadManyResourceBindingsController = makeController(
  userReadManyResourceBindingsRoute,
  async (c, respond) => {
    const db = c.get('db');
    const { data, pagination } = await paginate(c, db.resourceBinding, {
      where: await accessibleResourceBindingsWhere(c),
    });
    return respond.ok(data, { pagination });
  },
);
