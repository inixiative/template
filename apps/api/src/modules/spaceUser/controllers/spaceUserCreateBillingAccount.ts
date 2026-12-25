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
import { spaceUserCreateBillingAccountRoute } from '#/modules/spaceUser/routes/spaceUserCreateBillingAccount';

export const spaceUserCreateBillingAccountController = makeController(
  spaceUserCreateBillingAccountRoute,
  async (c, respond) => {
    const { organizationId, spaceId, userId } = contextResource<'spaceUser'>(c);
    const billingAccount = await createBillingAccount(
      { ownerModel: BillingAccountOwnerModel.SpaceUser, userId, organizationId, spaceId },
      c.req.valid('json'),
    );
    return respond.created(billingAccount);
  },
);
