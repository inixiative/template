/**
 * @atlas
 * @kind controller
 * @partOf feature:project, feature:billing
 * @uses feature:billing
 */
import { BillingResourceResourceModel } from '@template/db/generated/client/enums';
import { makeController } from '#/lib/utils/makeController';
import { readResourceBillingAccount } from '#/modules/billingAccount/services/readResourceBillingAccount';
import { projectResolveBillingAccountRoute } from '#/modules/project/routes/projectResolveBillingAccount';

export const projectResolveBillingAccountController = makeController(
  projectResolveBillingAccountRoute,
  async (c, respond) =>
    respond.ok(await readResourceBillingAccount(c, BillingResourceResourceModel.Project)),
);
