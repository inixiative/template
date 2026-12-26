/**
 * @atlas
 * @kind controller
 * @partOf feature:users
 * @uses primitive:routeTemplates, feature:segment
 */

import { db } from '@template/db';
import { actingUser } from '#/lib/context/actingUser';
import { paginate } from '#/lib/prisma/paginate';
import { makeController } from '#/lib/utils/makeController';
import { meReadManySegmentMembershipsRoute } from '#/modules/me/routes/meReadManySegmentMemberships';
import { includeSegmentForCustomer } from '#/modules/segment/queries/segmentIncludes';

export const meReadManySegmentMembershipsController = makeController(
  meReadManySegmentMembershipsRoute,
  async (c, respond) => {
    const user = actingUser(c)!;

    const { data, pagination } = await paginate(c, db.segmentMember, {
      where: { customerRelationship: { customerUserId: user.id }, segment: {} },
      include: includeSegmentForCustomer,
      omit: { manualMembership: true },
    });

    return respond.ok(data, { pagination });
  },
);
