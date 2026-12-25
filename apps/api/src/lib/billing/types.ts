/**
 * @atlas
 * @kind type
 * @partOf infrastructure:billing
 * @uses none
 */
import type { BillingAccountStatus, BillingProvider } from '@template/db/generated/client/enums';

export type PaymentMethodSummary = {
  type: string;
  brand: string | null;
  last4: string | null;
  expMonth: number | null;
  expYear: number | null;
};

export type BillingAccountState = {
  externalCustomerId: string | null;
  status: BillingAccountStatus;
  currentPeriodStart: Date | null;
  currentPeriodEnd: Date | null;
  cancelAtPeriodEnd: boolean;
  paymentMethod: PaymentMethodSummary | null;
};

export type EnsureCustomerInput = {
  billingAccountId: string;
  billingEmail: string;
  name: string;
};

export type EnsureCustomerResult = {
  externalCustomerId: string;
};

export type UpdateCustomerInput = {
  externalCustomerId: string;
  billingEmail?: string;
  name?: string;
};

export type CreateSetupSessionInput = {
  billingAccountId: string;
  successUrl: string;
  returnUrl: string;
};

export type CreatePortalSessionInput = {
  billingAccountId: string;
  returnUrl: string;
};

/** A provider page to send the person to. */
export type BillingSession = {
  url: string;
};

export type CancelBillingAccountInput = {
  billingAccountId: string;
};

export type FetchBillingAccountStateInput = {
  billingAccountId: string;
};

export type UsageEvent = {
  idempotencyKey: string;
  billingAccountId: string;
  meterName: string;
  value: number;
  occurredAt: Date;
  metadata?: Record<string, string | number | boolean>;
};

export type VerifyAndParseWebhookInput = {
  rawBody: string;
  headers: Headers;
};

/** The customer whose billing state the webhook says has changed, or null when it changes none. */
export type VerifyAndParseWebhookResult = {
  externalCustomerId: string | null;
};

export type BillingClient = {
  readonly provider: BillingProvider;
  ensureCustomer: (input: EnsureCustomerInput) => Promise<EnsureCustomerResult>;
  updateCustomer: (input: UpdateCustomerInput) => Promise<void>;
  createSetupSession: (input: CreateSetupSessionInput) => Promise<BillingSession>;
  createPortalSession: (input: CreatePortalSessionInput) => Promise<BillingSession>;
  cancelBillingAccount: (input: CancelBillingAccountInput) => Promise<void>;
  fetchBillingAccountState: (input: FetchBillingAccountStateInput) => Promise<BillingAccountState>;
  /** Records usage. A repeated idempotency key counts once, so a failed call can be sent again. */
  ingestUsageEvents: (events: readonly UsageEvent[]) => Promise<void>;
  verifyAndParseWebhook: (input: VerifyAndParseWebhookInput) => VerifyAndParseWebhookResult;
};
