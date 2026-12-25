/**
 * @atlas
 * @kind service
 * @partOf feature:billing
 * @uses feature:setting
 */
import {
  BillingAccountOwnerModel,
  BillingAccountSharing,
} from '@template/db/generated/client/enums';
import type { BillingOwner } from '#/modules/billingAccount/lib/billingOwnerWhere';
import { fetchSettingValue } from '#/modules/setting/services/fetchSettingValue';

export const SHARE_BILLING_ACCOUNTS_WITH_MEMBERS = 'billing.shareBillingAccountsWithMembers';

/** Whether an owner's members may use an account: its own choice, else the owner's setting. */
export const resolveIsShared = async (
  { ownerModel, organizationId, spaceId }: BillingOwner,
  sharing: BillingAccountSharing,
): Promise<boolean> => {
  const hasMembers =
    ownerModel === BillingAccountOwnerModel.Organization ||
    ownerModel === BillingAccountOwnerModel.Space;
  if (!hasMembers) return false;
  if (sharing !== BillingAccountSharing.inherit) return sharing === BillingAccountSharing.on;

  const owner =
    ownerModel === BillingAccountOwnerModel.Space
      ? { id: spaceId, organizationId }
      : { id: organizationId };
  return (await fetchSettingValue(ownerModel, owner, SHARE_BILLING_ACCOUNTS_WITH_MEMBERS)) === true;
};
