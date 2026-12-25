/**
 * @atlas
 * @kind controller
 * @partOf feature:tenancy, feature:billing
 * @uses feature:billing
 */
import { BillingResourceResourceModel } from '@template/db/generated/client/enums';
import { makeController } from '#/lib/utils/makeController';
import { readResourceBillingAccount } from '#/modules/billingAccount/services/readResourceBillingAccount';
import { spaceUserResolveBillingAccountRoute } from '#/modules/spaceUser/routes/spaceUserResolveBillingAccount';

export const spaceUserResolveBillingAccountController = makeController(
  spaceUserResolveBillingAccountRoute,
  async (c, respond) =>
    respond.ok(await readResourceBillingAccount(c, BillingResourceResourceModel.SpaceUser)),
);
