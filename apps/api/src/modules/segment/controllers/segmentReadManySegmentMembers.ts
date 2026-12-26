/**
 * @atlas
 * @kind controller
 * @partOf feature:segment
 * @uses primitive:routeTemplates
 */
import { db } from '@template/db';
import { contextResource } from '#/lib/context/contextResource';
import { paginate } from '#/lib/prisma/paginate';
import { makeController } from '#/lib/utils/makeController';
import { includeCustomer } from '#/modules/customerRelationship/queries/customerRelationshipIncludes';
import { segmentReadManySegmentMembersRoute } from '#/modules/segment/routes/segmentReadManySegmentMembers';

export const segmentReadManySegmentMembersController = makeController(
  segmentReadManySegmentMembersRoute,
  async (c, respond) => {
    const segment = contextResource<'segment'>(c);

    const { data, pagination } = await paginate(c, db.segmentMember, {
      where: { segmentId: segment.id },
      include: { customerRelationship: { include: includeCustomer } },
    });

    return respond.ok(data, { pagination });
  },
);
