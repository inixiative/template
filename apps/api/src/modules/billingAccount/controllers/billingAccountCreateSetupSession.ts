/**
 * @atlas
 * @kind controller
 * @partOf feature:billing
 */
import { contextResource } from '#/lib/context/contextResource';
import { makeController } from '#/lib/utils/makeController';
import { billingAccountCreateSetupSessionRoute } from '#/modules/billingAccount/routes/billingAccountCreateSetupSession';
import { createBillingSetupSession } from '#/modules/billingAccount/services/createBillingSetupSession';

export const billingAccountCreateSetupSessionController = makeController(
  billingAccountCreateSetupSessionRoute,
  async (c, respond) => {
    const billingAccount = contextResource<'billingAccount'>(c);
    const session = await createBillingSetupSession(billingAccount, c.req.valid('json'));
    return respond.ok(session);
  },
);
