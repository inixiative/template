/**
 * @atlas
 * @kind controller
 * @partOf feature:users
 * @uses primitive:routeTemplates, feature:segment
 */
import { db } from '@template/db';
import { contextResource } from '#/lib/context/contextResource';
import { paginate } from '#/lib/prisma/paginate';
import { makeController } from '#/lib/utils/makeController';
import { includeSegmentForCustomer } from '#/modules/segment/queries/segmentIncludes';
import { userReadManySegmentMembershipsRoute } from '#/modules/user/routes/userReadManySegmentMemberships';

export const userReadManySegmentMembershipsController = makeController(
  userReadManySegmentMembershipsRoute,
  async (c, respond) => {
    const user = contextResource<'user'>(c);

    const { data, pagination } = await paginate(c, db.segmentMember, {
      where: { customerRelationship: { customerUserId: user.id }, segment: {} },
      include: includeSegmentForCustomer,
      omit: { manualMembership: true },
    });

    return respond.ok(data, { pagination });
  },
);
