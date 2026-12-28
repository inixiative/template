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
import { organizationReadManyInquiriesSentRoute } from '#/modules/organization/routes/organizationReadManyInquiriesSent';

export const organizationReadManyInquiriesSentController = makeController(
  organizationReadManyInquiriesSentRoute,
  async (c, respond) => {
    const { data, pagination } = await paginate(c, db.inquiry, {
      where: {
        ...wherePolymorphicPartyIsOneOf('Inquiry', 'sourceModel', [
          {
            ownerIdsByModel: {
              Organization: contextResource<'organization'>(c).id,
              Space: null,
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
