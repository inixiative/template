/**
 * @atlas
 * @kind controller
 * @partOf feature:tenancy, feature:files
 * @uses primitive:routeTemplates, infrastructure:prisma
 */
import { db } from '@template/db';
import { contextResource } from '#/lib/context/contextResource';
import { paginate } from '#/lib/paginate';
import { fetchAdmittedRecordsWhere } from '#/lib/prisma/admittedRecordsWhere';
import { submodelOwnerWhere } from '#/lib/prisma/submodelOwnerWhere';
import { makeController } from '#/lib/utils/makeController';
import { includeResourceBinding } from '#/modules/resourceBinding/queries/resourceBindingIncludes';
import { spaceReadManyResourceBindingsRoute } from '#/modules/space/routes/spaceReadManyResourceBindings';

export const spaceReadManyResourceBindingsController = makeController(
  spaceReadManyResourceBindingsRoute,
  async (c, respond) => {
    const space = contextResource<'space'>(c);
    const { data, pagination } = await paginate(c, db.resourceBinding, {
      where: await fetchAdmittedRecordsWhere(c, 'resourceBinding', 'read', {
        rootWhere: {
          OR: [submodelOwnerWhere(c), { targetModel: 'Space', targetSpaceId: space.id }],
        },
      }),
      include: includeResourceBinding,
    });
    return respond.ok(data, { pagination });
  },
);
