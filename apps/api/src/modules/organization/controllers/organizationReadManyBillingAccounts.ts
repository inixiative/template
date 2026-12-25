/**
 * @atlas
 * @kind controller
 * @partOf feature:tenancy, feature:billing
 * @uses feature:billing, primitive:authz
 */
import { paginate } from '#/lib/prisma/paginate';
import { makeController } from '#/lib/utils/makeController';
import { ownerBillingAccountsQuery } from '#/modules/billingAccount/queries/ownerBillingAccountsQuery';
import { organizationReadManyBillingAccountsRoute } from '#/modules/organization/routes/organizationReadManyBillingAccounts';

export const organizationReadManyBillingAccountsController = makeController(
  organizationReadManyBillingAccountsRoute,
  async (c, respond) => {
    const { data, pagination } = await paginate(
      c,
      c.get('db').billingAccount,
      await ownerBillingAccountsQuery(c),
    );
    return respond.ok(data, { pagination });
  },
);
