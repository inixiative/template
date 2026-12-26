/**
 * @atlas
 * @kind controller
 * @partOf feature:tenancy
 * @uses primitive:routeTemplates, feature:customer
 */
import { db } from '@template/db';
import { contextResource } from '#/lib/context/contextResource';
import { paginate } from '#/lib/prisma/paginate';
import { makeController } from '#/lib/utils/makeController';
import { includeProvider } from '#/modules/customerRelationship/queries/customerRelationshipIncludes';
import { spaceReadManyProvidersRoute } from '#/modules/space/routes/spaceReadManyProviders';

export const spaceReadManyProvidersController = makeController(
  spaceReadManyProvidersRoute,
  async (c, respond) => {
    const space = contextResource<'space'>(c);

    const { data, pagination } = await paginate(c, db.customerRelationship, {
      where: { customerSpaceId: space.id },
      include: includeProvider,
    });

    return respond.ok(data, { pagination });
  },
);
