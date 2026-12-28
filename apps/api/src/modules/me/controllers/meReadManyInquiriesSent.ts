/**
 * @atlas
 * @kind controller
 * @partOf feature:users
 */
import { db, wherePolymorphicPartyIsOneOf } from '@template/db';
import { actingUser } from '#/lib/context/actingUser';
import { paginate } from '#/lib/paginate';
import { makeController } from '#/lib/utils/makeController';
import { includeInquiryResponse } from '#/modules/inquiry/queries/inquiryIncludes';
import { meReadManyInquiriesSentRoute } from '#/modules/me/routes/meReadManyInquiriesSent';

export const meReadManyInquiriesSentController = makeController(
  meReadManyInquiriesSentRoute,
  async (c, respond) => {
    const { data, pagination } = await paginate(c, db.inquiry, {
      where: {
        ...wherePolymorphicPartyIsOneOf('Inquiry', 'sourceModel', [
          { ownerIdsByModel: { User: actingUser(c)!.id } },
        ]),
      },
      orNullFields: ['expiresAt'],
      include: includeInquiryResponse,
    });
    return respond.ok(data, { pagination });
  },
);
