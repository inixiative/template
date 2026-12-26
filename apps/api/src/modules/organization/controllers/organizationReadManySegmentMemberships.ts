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
import { organizationReadManySegmentMembershipsRoute } from '#/modules/organization/routes/organizationReadManySegmentMemberships';
import { includeSegmentForCustomer } from '#/modules/segment/queries/segmentIncludes';

export const organizationReadManySegmentMembershipsController = makeController(
  organizationReadManySegmentMembershipsRoute,
  async (c, respond) => {
    const organization = contextResource<'organization'>(c);

    const { data, pagination } = await paginate(c, db.segmentMember, {
      where: {
        customerRelationship: { customerOrganizationId: organization.id },
        segment: {},
      },
      include: includeSegmentForCustomer,
      omit: { manualMembership: true },
    });

    return respond.ok(data, { pagination });
  },
);
