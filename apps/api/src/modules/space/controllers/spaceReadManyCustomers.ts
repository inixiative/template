/**
 * @atlas
 * @kind controller
 * @partOf feature:tenancy
 * @uses primitive:routeTemplates, feature:customer
 */
import { contextResource } from '#/lib/context/contextResource';
import { paginate } from '#/lib/prisma/paginate';
import { makeController } from '#/lib/utils/makeController';
import { includeCustomer } from '#/modules/customerRelationship/queries/customerRelationshipIncludes';
import { customerListSearchPaths } from '#/modules/customerRelationship/schemas/customerRelationshipSchemas';
import { spaceReadManyCustomersRoute } from '#/modules/space/routes/spaceReadManyCustomers';

export const spaceReadManyCustomersController = makeController(
  spaceReadManyCustomersRoute,
  async (c, respond) => {
    const db = c.get('db');
    const space = contextResource<'space'>(c);

    const { data, pagination } = await paginate(c, db.customerRelationship, {
      where: { providerSpaceId: space.id },
      include: includeCustomer,
      searchPaths: customerListSearchPaths,
    });

    return respond.ok(data, { pagination });
  },
);
