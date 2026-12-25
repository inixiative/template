/**
 * @atlas
 * @kind controller
 * @partOf feature:users, feature:billing
 * @uses feature:billing
 */
import { BillingAccountOwnerModel } from '@template/db/generated/client/enums';
import { actingUser } from '#/lib/context/actingUser';
import { makeController } from '#/lib/utils/makeController';
import { createBillingAccount } from '#/modules/billingAccount/services/createBillingAccount';
import { meCreateBillingAccountRoute } from '#/modules/me/routes/meCreateBillingAccount';

export const meCreateBillingAccountController = makeController(
  meCreateBillingAccountRoute,
  async (c, respond) => {
    const user = actingUser(c)!;
    const billingAccount = await createBillingAccount(
      {
        ownerModel: BillingAccountOwnerModel.User,
        userId: user.id,
        organizationId: null,
        spaceId: null,
      },
      c.req.valid('json'),
    );
    return respond.created(billingAccount);
  },
);
