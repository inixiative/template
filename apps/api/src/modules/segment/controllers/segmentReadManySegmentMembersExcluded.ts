/**
 * @atlas
 * @kind controller
 * @partOf feature:segment
 * @uses primitive:routeTemplates, infrastructure:prisma
 */
import { db } from '@template/db';
import { notDeletedIncludes, notDeletedWhere } from '@template/db/extensions/softDeleteScope';
import { contextResource } from '#/lib/context/contextResource';
import { paginate } from '#/lib/prisma/paginate';
import { makeController } from '#/lib/utils/makeController';
import { includeCustomer } from '#/modules/customerRelationship/queries/customerRelationshipIncludes';
import { segmentReadManySegmentMembersExcludedRoute } from '#/modules/segment/routes/segmentReadManySegmentMembersExcluded';

const includeMemberCustomer = { customerRelationship: { include: includeCustomer } };

export const segmentReadManySegmentMembersExcludedController = makeController(
  segmentReadManySegmentMembersExcludedRoute,
  async (c, respond) => {
    const segment = contextResource<'segment'>(c);

    // why: only the member rows are read deleted; a deleted customer stays hidden
    const { data, pagination } = await db.withDeleted(() =>
      paginate(c, db.segmentMember, {
        where: {
          segmentId: segment.id,
          customerRelationship: notDeletedWhere('CustomerRelationship', {}),
        },
        include: notDeletedIncludes(
          'SegmentMember',
          includeMemberCustomer,
        ) as typeof includeMemberCustomer,
      }),
    );

    return respond.ok(data, { pagination });
  },
);
