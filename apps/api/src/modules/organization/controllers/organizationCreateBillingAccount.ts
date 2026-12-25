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
import { organizationCreateBillingAccountRoute } from '#/modules/organization/routes/organizationCreateBillingAccount';

export const organizationCreateBillingAccountController = makeController(
  organizationCreateBillingAccountRoute,
  async (c, respond) => {
    const organization = contextResource<'organization'>(c);
    const billingAccount = await createBillingAccount(
      {
        ownerModel: BillingAccountOwnerModel.Organization,
        userId: null,
        organizationId: organization.id,
        spaceId: null,
      },
      c.req.valid('json'),
    );
    return respond.created(billingAccount);
  },
);
