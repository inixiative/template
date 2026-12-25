/**
 * @atlas
 * @kind controller
 * @partOf feature:project, feature:billing
 * @uses feature:billing
 */
import { BillingResourceResourceModel } from '@template/db/generated/client/enums';
import { makeController } from '#/lib/utils/makeController';
import { readResourceBillingAccount } from '#/modules/billingAccount/services/readResourceBillingAccount';
import { projectIntegrationResolveBillingAccountRoute } from '#/modules/projectIntegration/routes/projectIntegrationResolveBillingAccount';

export const projectIntegrationResolveBillingAccountController = makeController(
  projectIntegrationResolveBillingAccountRoute,
  async (c, respond) =>
    respond.ok(
      await readResourceBillingAccount(c, BillingResourceResourceModel.ProjectIntegration),
    ),
);
