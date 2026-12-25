/**
 * @atlas
 * @kind controller
 * @partOf feature:tenancy, feature:billing
 * @uses feature:billing, primitive:authz
 */
import { fetchSubmodelAdmittedRecordsWhere } from '#/lib/prisma/admittedRecordsWhere';
import { paginate } from '#/lib/prisma/paginate';
import { makeController } from '#/lib/utils/makeController';
import { spaceReadManyBillingAccountsRoute } from '#/modules/space/routes/spaceReadManyBillingAccounts';

export const spaceReadManyBillingAccountsController = makeController(
  spaceReadManyBillingAccountsRoute,
  async (c, respond) => {
    const db = c.get('db');
    const where = await fetchSubmodelAdmittedRecordsWhere(c);
    const { data, pagination } = await paginate(c, db.billingAccount, {
      where,
      orderBy: [{ isDefault: 'desc' }, { createdAt: 'asc' }],
    });
    return respond.ok(data, { pagination });
  },
);
