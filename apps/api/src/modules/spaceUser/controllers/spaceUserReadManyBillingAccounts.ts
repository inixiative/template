/**
 * @atlas
 * @kind controller
 * @partOf feature:tenancy, feature:billing
 * @uses feature:billing, primitive:authz
 */
import { paginate } from '#/lib/prisma/paginate';
import { makeController } from '#/lib/utils/makeController';
import { ownerBillingAccountsQuery } from '#/modules/billingAccount/queries/ownerBillingAccountsQuery';
import { spaceUserReadManyBillingAccountsRoute } from '#/modules/spaceUser/routes/spaceUserReadManyBillingAccounts';

export const spaceUserReadManyBillingAccountsController = makeController(
  spaceUserReadManyBillingAccountsRoute,
  async (c, respond) => {
    const { data, pagination } = await paginate(
      c,
      c.get('db').billingAccount,
      await ownerBillingAccountsQuery(c),
    );
    return respond.ok(data, { pagination });
  },
);
