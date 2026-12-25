/**
 * @atlas
 * @kind controller
 * @partOf feature:billing
 */
import { contextResource } from '#/lib/context/contextResource';
import { makeController } from '#/lib/utils/makeController';
import { billingAccountCreatePortalSessionRoute } from '#/modules/billingAccount/routes/billingAccountCreatePortalSession';
import { createBillingPortalSession } from '#/modules/billingAccount/services/createBillingPortalSession';

export const billingAccountCreatePortalSessionController = makeController(
  billingAccountCreatePortalSessionRoute,
  async (c, respond) => {
    const billingAccount = contextResource<'billingAccount'>(c);
    const { returnUrl } = c.req.valid('json');
    const session = await createBillingPortalSession(billingAccount, returnUrl);
    return respond.ok(session);
  },
);
