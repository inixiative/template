/**
 * @atlas
 * @kind service
 * @partOf feature:billing
 * @uses feature:setting
 */
import { BillingAccountOwnerModel } from '@template/db/generated/client/enums';
import type { BillingOwner } from '#/modules/billingAccount/lib/billingOwnerWhere';
import { fetchSettingValue } from '#/modules/setting/services/fetchSettingValue';

const ALLOW_SPACE_BILLING = 'billing.allowSpaceBilling';
const ALLOW_ORGANIZATION_USER_BILLING = 'billing.allowOrganizationUserBilling';
const ALLOW_SPACE_USER_BILLING = 'billing.allowSpaceUserBilling';

export const ALLOW_BILLING_SETTING_KEYS: readonly string[] = [
  ALLOW_SPACE_BILLING,
  ALLOW_ORGANIZATION_USER_BILLING,
  ALLOW_SPACE_USER_BILLING,
];

/** Whether the settings above an owner let it hold and use billing accounts. */
export const isBillingOwnerAllowed = async ({
  ownerModel,
  organizationId,
  spaceId,
  userId,
}: BillingOwner): Promise<boolean> => {
  const organization = { id: organizationId };
  const allowsSpaceBilling = () =>
    fetchSettingValue('Organization', organization, ALLOW_SPACE_BILLING);
  const allowsOrganizationUserBilling = () =>
    fetchSettingValue('Organization', organization, ALLOW_ORGANIZATION_USER_BILLING);

  switch (ownerModel) {
    case BillingAccountOwnerModel.User:
    case BillingAccountOwnerModel.Organization:
      return true;
    case BillingAccountOwnerModel.Space:
      return (await allowsSpaceBilling()) === true;
    case BillingAccountOwnerModel.OrganizationUser:
      return (await allowsOrganizationUserBilling()) === true;
    case BillingAccountOwnerModel.SpaceUser: {
      const [
        spaceBilling,
        organizationUserBilling,
        spaceUserBillingOnSpace,
        spaceUserBillingOnOrganizationUser,
      ] = await Promise.all([
        allowsSpaceBilling(),
        allowsOrganizationUserBilling(),
        fetchSettingValue('Space', { id: spaceId, organizationId }, ALLOW_SPACE_USER_BILLING),
        fetchSettingValue('OrganizationUser', { organizationId, userId }, ALLOW_SPACE_USER_BILLING),
      ]);
      return (
        (spaceBilling === true || organizationUserBilling === true) &&
        spaceUserBillingOnSpace === true &&
        spaceUserBillingOnOrganizationUser === true
      );
    }
  }
};
