/**
 * @atlas
 * @kind constant
 * @partOf primitive:shared, feature:billing
 * @uses none
 */
export const allowSpaceBilling = {
  valueType: 'boolean',
  defaultValue: false,
  label: 'Allow Space Billing',
  description: 'Allow spaces in this organization to create and use their own billing accounts.',
} as const;

export const allowOrganizationUserBilling = {
  valueType: 'boolean',
  defaultValue: false,
  label: 'Allow Member Billing',
  description: 'Allow organization members to create and use their own billing accounts.',
} as const;

export const allowSpaceUserBilling = {
  valueType: 'boolean',
  defaultValue: false,
  label: 'Allow Space Member Billing',
  description: 'Allow space members to create and use their own billing accounts.',
} as const;

export const shareBillingAccountsWithMembers = {
  valueType: 'boolean',
  defaultValue: false,
  label: 'Share Billing Accounts with Members',
  description: 'Default sharing policy for billing accounts set to inherit.',
} as const;
