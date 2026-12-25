/**
 * @atlas
 * @kind controller
 * @partOf feature:tenancy, feature:billing
 * @uses feature:billing
 */
import { BillingResourceResourceModel } from '@template/db/generated/client/enums';
import { makeController } from '#/lib/utils/makeController';
import { readResourceBillingAccount } from '#/modules/billingAccount/services/readResourceBillingAccount';
import { organizationUserResolveBillingAccountRoute } from '#/modules/organizationUser/routes/organizationUserResolveBillingAccount';

export const organizationUserResolveBillingAccountController = makeController(
  organizationUserResolveBillingAccountRoute,
  async (c, respond) =>
    respond.ok(await readResourceBillingAccount(c, BillingResourceResourceModel.OrganizationUser)),
);
