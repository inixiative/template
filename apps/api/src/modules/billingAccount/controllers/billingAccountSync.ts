/**
 * @atlas
 * @kind controller
 * @partOf feature:billing
 */
import { contextResource } from '#/lib/context/contextResource';
import { makeController } from '#/lib/utils/makeController';
import { billingAccountSyncRoute } from '#/modules/billingAccount/routes/billingAccountSync';
import { syncBillingAccount } from '#/modules/billingAccount/services/syncBillingAccount';

export const billingAccountSyncController = makeController(
  billingAccountSyncRoute,
  async (c, respond) => respond.ok(await syncBillingAccount(contextResource<'billingAccount'>(c))),
);
