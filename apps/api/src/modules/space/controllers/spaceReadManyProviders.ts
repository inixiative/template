/**
 * @atlas
 * @kind controller
 * @partOf feature:tenancy
 * @uses primitive:routeTemplates, feature:customer
 */
import { contextResource } from '#/lib/context/contextResource';
import { paginate } from '#/lib/prisma/paginate';
import { makeController } from '#/lib/utils/makeController';
import { includeProvider } from '#/modules/customerRelationship/queries/customerRelationshipIncludes';
import { providerListSearchPaths } from '#/modules/customerRelationship/schemas/customerRelationshipSchemas';
import { spaceReadManyProvidersRoute } from '#/modules/space/routes/spaceReadManyProviders';

export const spaceReadManyProvidersController = makeController(
  spaceReadManyProvidersRoute,
  async (c, respond) => {
    const db = c.get('db');
    const space = contextResource<'space'>(c);

    const { data, pagination } = await paginate(c, db.customerRelationship, {
      where: { customerSpaceId: space.id },
      include: includeProvider,
      searchPaths: providerListSearchPaths,
    });

    return respond.ok(data, { pagination });
  },
);
