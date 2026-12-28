/**
 * @atlas
 * @kind controller
 * @partOf feature:tenancy
 */
import { db, wherePolymorphicPartyIsOneOf } from '@template/db';
import { contextResource } from '#/lib/context/contextResource';
import { paginate } from '#/lib/paginate';
import { makeController } from '#/lib/utils/makeController';
import { includeInquiryResponse } from '#/modules/inquiry/queries/inquiryIncludes';
import { spaceReadManyInquiriesSentRoute } from '#/modules/space/routes/spaceReadManyInquiriesSent';

export const spaceReadManyInquiriesSentController = makeController(
  spaceReadManyInquiriesSentRoute,
  async (c, respond) => {
    const space = contextResource<'space'>(c);
    const { data, pagination } = await paginate(c, db.inquiry, {
      where: {
        ...wherePolymorphicPartyIsOneOf('Inquiry', 'sourceModel', [
          {
            ownerIdsByModel: {
              Organization: space.organizationId,
              Space: space.id,
              User: null,
            },
          },
        ]),
      },
      orNullFields: ['expiresAt'],
      include: includeInquiryResponse,
    });
    return respond.ok(data, { pagination });
  },
);
