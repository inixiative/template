/**
 * @atlas
 * @kind controller
 * @partOf feature:segment
 * @uses primitive:routeTemplates
 */
import { indexBy } from '@template/shared/utils/indexBy';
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

    const { data: segmentMembers, pagination } = await db.withDeleted(() =>
      paginate(c, db.segmentMember, {
        where: { segmentId: segment.id, customerRelationship: { deletedAt: null } },
      }),
    );
    // why: only the member rows are read deleted; a deleted customer stays hidden
    const customerRelationships = indexBy(
      await db.customerRelationship.findMany({
        where: { id: { in: segmentMembers.map((member) => member.customerRelationshipId) } },
        include: includeCustomer,
      }),
      (customerRelationship) => customerRelationship.id,
    );

    return respond.ok(
      segmentMembers.flatMap((member) => {
        const customerRelationship = customerRelationships.get(member.customerRelationshipId);
        return customerRelationship ? [{ ...member, customerRelationship }] : [];
      }),
      { pagination },
    );
  },
);
