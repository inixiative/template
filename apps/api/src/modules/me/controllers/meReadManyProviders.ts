/**
 * @atlas
 * @kind controller
 * @partOf feature:users
 * @uses primitive:routeTemplates, feature:customer
 */
import { db } from '@template/db';
import { actingUser } from '#/lib/context/actingUser';
import { paginate } from '#/lib/prisma/paginate';
import { makeController } from '#/lib/utils/makeController';
import { includeProvider } from '#/modules/customerRelationship/queries/customerRelationshipIncludes';
import { meReadManyProvidersRoute } from '#/modules/me/routes/meReadManyProviders';

export const meReadManyProvidersController = makeController(
  meReadManyProvidersRoute,
  async (c, respond) => {
    const user = actingUser(c)!;

    const { data, pagination } = await paginate(c, db.customerRelationship, {
      where: { customerUserId: user.id },
      include: includeProvider,
    });

    return respond.ok(data, { pagination });
  },
);
