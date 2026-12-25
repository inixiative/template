/**
 * @atlas
 * @kind constant
 * @partOf feature:billing
 * @uses infrastructure:prisma
 */
import {
  BillingAccountOwnerModel,
  BillingResourceResourceModel,
} from '@template/db/generated/client/enums';

/** Every model an account can pay for: the owners that hold accounts, and what an account is assigned to. */
export const BILLABLE_MODELS = {
  ...BillingAccountOwnerModel,
  ...BillingResourceResourceModel,
} as const;

export type BillableModel = keyof typeof BILLABLE_MODELS;
