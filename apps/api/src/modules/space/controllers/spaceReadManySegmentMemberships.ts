/**
 * @atlas
 * @kind controller
 * @partOf feature:tenancy
 * @uses primitive:routeTemplates
 */
import { db } from '@template/db';
import { contextResource } from '#/lib/context/contextResource';
import { paginate } from '#/lib/prisma/paginate';
import { makeController } from '#/lib/utils/makeController';
import { includeSegmentForCustomer } from '#/modules/segment/queries/segmentIncludes';
import { spaceReadManySegmentMembershipsRoute } from '#/modules/space/routes/spaceReadManySegmentMemberships';

export const spaceReadManySegmentMembershipsController = makeController(
  spaceReadManySegmentMembershipsRoute,
  async (c, respond) => {
    const space = contextResource<'space'>(c);

    const { data, pagination } = await paginate(c, db.segmentMember, {
      where: { customerRelationship: { customerSpaceId: space.id }, segment: {} },
      include: includeSegmentForCustomer,
      omit: { manualMembership: true },
    });

    return respond.ok(data, { pagination });
  },
);
