/**
 * @atlas
 * @kind controller
 * @partOf feature:users
 * @uses primitive:routeTemplates, feature:customer
 */
import { actingUser } from '#/lib/context/actingUser';
import { paginate } from '#/lib/prisma/paginate';
import { makeController } from '#/lib/utils/makeController';
import { includeProvider } from '#/modules/customerRelationship/queries/customerRelationshipIncludes';
import { providerListSearchPaths } from '#/modules/customerRelationship/schemas/customerRelationshipSchemas';
import { meReadManyProvidersRoute } from '#/modules/me/routes/meReadManyProviders';

export const meReadManyProvidersController = makeController(
  meReadManyProvidersRoute,
  async (c, respond) => {
    const db = c.get('db');
    const user = actingUser(c)!;

    const { data, pagination } = await paginate(c, db.customerRelationship, {
      where: { customerUserId: user.id },
      include: includeProvider,
      searchPaths: providerListSearchPaths,
    });

    return respond.ok(data, { pagination });
  },
);
