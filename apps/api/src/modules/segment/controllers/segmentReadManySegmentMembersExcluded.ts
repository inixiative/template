/**
 * @atlas
 * @kind controller
 * @partOf feature:segment
 * @uses primitive:routeTemplates
 */
import { contextResource } from '#/lib/context/contextResource';
import { paginate } from '#/lib/prisma/paginate';
import { makeController } from '#/lib/utils/makeController';
import { includeCustomer } from '#/modules/customerRelationship/queries/customerRelationshipIncludes';
import { segmentReadManySegmentMembersExcludedRoute } from '#/modules/segment/routes/segmentReadManySegmentMembersExcluded';

export const segmentReadManySegmentMembersExcludedController = makeController(
  segmentReadManySegmentMembersExcludedRoute,
  async (c, respond) => {
    const db = c.get('db');
    const segment = contextResource<'segment'>(c);

    // why: an excluded member is a deleted row, but a deleted customer is not one
    const { data, pagination } = await db.withDeleted(() =>
      paginate(c, db.segmentMember, {
        where: { segmentId: segment.id, customerRelationship: { deletedAt: null } },
        include: { customerRelationship: { include: includeCustomer } },
      }),
    );

    return respond.ok(data, { pagination });
  },
);
