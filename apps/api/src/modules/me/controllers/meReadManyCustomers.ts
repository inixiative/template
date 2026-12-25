/**
 * @atlas
 * @kind controller
 * @partOf feature:users
 * @uses primitive:routeTemplates, feature:customer
 */
import { actingUser } from '#/lib/context/actingUser';
import { paginate } from '#/lib/prisma/paginate';
import { makeController } from '#/lib/utils/makeController';
import { includeCustomer } from '#/modules/customerRelationship/queries/customerRelationshipIncludes';
import { customerListSearchPaths } from '#/modules/customerRelationship/schemas/customerRelationshipSchemas';
import { meReadManyCustomersRoute } from '#/modules/me/routes/meReadManyCustomers';

export const meReadManyCustomersController = makeController(
  meReadManyCustomersRoute,
  async (c, respond) => {
    const db = c.get('db');
    const user = actingUser(c)!;

    const { data, pagination } = await paginate(c, db.customerRelationship, {
      where: { providerUserId: user.id },
      include: includeCustomer,
      searchPaths: customerListSearchPaths,
    });

    return respond.ok(data, { pagination });
  },
);
