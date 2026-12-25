/**
 * @atlas
 * @kind controller
 * @partOf feature:billing
 */
import { contextResource } from '#/lib/context/contextResource';
import { makeController } from '#/lib/utils/makeController';
import { billingAccountDeleteRoute } from '#/modules/billingAccount/routes/billingAccountDelete';
import { deleteBillingAccount } from '#/modules/billingAccount/services/deleteBillingAccount';

export const billingAccountDeleteController = makeController(
  billingAccountDeleteRoute,
  async (c, respond) => {
    await deleteBillingAccount(contextResource<'billingAccount'>(c));
    return respond.noContent();
  },
);
