/**
 * @atlas
 * @kind controller
 * @partOf feature:billing
 */
import { contextResource } from '#/lib/context/contextResource';
import { makeController } from '#/lib/utils/makeController';
import { billingAccountUpdateRoute } from '#/modules/billingAccount/routes/billingAccountUpdate';
import { updateBillingAccount } from '#/modules/billingAccount/services/updateBillingAccount';

export const billingAccountUpdateController = makeController(
  billingAccountUpdateRoute,
  async (c, respond) => {
    const billingAccount = contextResource<'billingAccount'>(c);
    return respond.ok(await updateBillingAccount(billingAccount, c.req.valid('json')));
  },
);
