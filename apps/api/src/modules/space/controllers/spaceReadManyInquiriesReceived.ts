/**
 * @atlas
 * @kind controller
 * @partOf feature:tenancy
 */
import { db, wherePolymorphicPartyIsOneOf } from '@template/db';
import { InquiryStatus } from '@template/db/generated/client/enums';
import { contextResource } from '#/lib/context/contextResource';
import { paginate } from '#/lib/paginate';
import { makeController } from '#/lib/utils/makeController';
import { includeInquiryResponse } from '#/modules/inquiry/queries/inquiryIncludes';
import { spaceReadManyInquiriesReceivedRoute } from '#/modules/space/routes/spaceReadManyInquiriesReceived';

export const spaceReadManyInquiriesReceivedController = makeController(
  spaceReadManyInquiriesReceivedRoute,
  async (c, respond) => {
    const space = contextResource<'space'>(c);
    const { data, pagination } = await paginate(c, db.inquiry, {
      where: {
        ...wherePolymorphicPartyIsOneOf('Inquiry', 'targetModel', [
          {
            ownerIdsByModel: {
              Organization: space.organizationId,
              Space: space.id,
              User: null,
            },
          },
        ]),
        status: { notIn: [InquiryStatus.draft, InquiryStatus.canceled] },
      },
      orNullFields: ['expiresAt'],
      include: includeInquiryResponse,
    });
    return respond.ok(data, { pagination });
  },
);
