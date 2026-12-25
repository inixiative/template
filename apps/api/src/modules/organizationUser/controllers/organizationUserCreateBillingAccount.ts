/**
 * @atlas
 * @kind controller
 * @partOf feature:tenancy, feature:billing
 * @uses feature:billing
 */
import { BillingAccountOwnerModel } from '@template/db/generated/client/enums';
import { contextResource } from '#/lib/context/contextResource';
import { makeController } from '#/lib/utils/makeController';
import { createBillingAccount } from '#/modules/billingAccount/services/createBillingAccount';
import { organizationUserCreateBillingAccountRoute } from '#/modules/organizationUser/routes/organizationUserCreateBillingAccount';

export const organizationUserCreateBillingAccountController = makeController(
  organizationUserCreateBillingAccountRoute,
  async (c, respond) => {
    const { organizationId, userId } = contextResource<'organizationUser'>(c);
    const billingAccount = await createBillingAccount(
      {
        ownerModel: BillingAccountOwnerModel.OrganizationUser,
        userId,
        organizationId,
        spaceId: null,
      },
      c.req.valid('json'),
    );
    return respond.created(billingAccount);
  },
);
