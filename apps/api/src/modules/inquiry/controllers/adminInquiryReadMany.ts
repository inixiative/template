/**
 * @atlas
 * @kind controller
 * @partOf feature:inquiry, superadmin
 * @uses primitive:routeTemplates, infrastructure:prisma
 */
import { db } from '@template/db';
import { paginate } from '#/lib/prisma/paginate';
import { makeController } from '#/lib/utils/makeController';
import { includeInquiryResponse } from '#/modules/inquiry/queries/inquiryIncludes';
import { adminInquiryReadManyRoute } from '#/modules/inquiry/routes/adminInquiryReadMany';

export const adminInquiryReadManyController = makeController(
  adminInquiryReadManyRoute,
  async (c, respond) => {
    const { data, pagination } = await paginate(c, db.inquiry, {
      orNullFields: ['expiresAt'],
      include: includeInquiryResponse,
    });

    return respond.ok(data, { pagination });
  },
);
