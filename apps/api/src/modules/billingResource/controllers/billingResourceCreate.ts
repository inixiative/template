/**
 * @atlas
 * @kind controller
 * @partOf feature:billing
 */
import { makeController } from '#/lib/utils/makeController';
import { billingResourceCreateRoute } from '#/modules/billingResource/routes/billingResourceCreate';
import { createBillingResource } from '#/modules/billingResource/services/createBillingResource';

export const billingResourceCreateController = makeController(
  billingResourceCreateRoute,
  async (c, respond) => {
    const billingResource = await createBillingResource(c.get('permix'), c.req.valid('json'));
    return respond.created(billingResource);
  },
);
