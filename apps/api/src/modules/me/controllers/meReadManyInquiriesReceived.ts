/**
 * @atlas
 * @kind controller
 * @partOf feature:users
 */
import { db, wherePolymorphicPartyIsOneOf } from '@template/db';
import { InquiryStatus } from '@template/db/generated/client/enums';
import { actingUser } from '#/lib/context/actingUser';
import { paginate } from '#/lib/paginate';
import { makeController } from '#/lib/utils/makeController';
import { includeInquiryResponse } from '#/modules/inquiry/queries/inquiryIncludes';
import { meReadManyInquiriesReceivedRoute } from '#/modules/me/routes/meReadManyInquiriesReceived';

export const meReadManyInquiriesReceivedController = makeController(
  meReadManyInquiriesReceivedRoute,
  async (c, respond) => {
    const { data, pagination } = await paginate(c, db.inquiry, {
      where: {
        ...wherePolymorphicPartyIsOneOf('Inquiry', 'targetModel', [
          { ownerIdsByModel: { User: actingUser(c)!.id } },
        ]),
        status: { notIn: [InquiryStatus.draft, InquiryStatus.canceled] },
      },
      orNullFields: ['expiresAt'],
      include: includeInquiryResponse,
    });
    return respond.ok(data, { pagination });
  },
);
