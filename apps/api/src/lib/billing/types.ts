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
  externalSubscriptionId: string | null;
  status: BillingAccountStatus;
  currentPeriodStart: Date | null;
  currentPeriodEnd: Date | null;
  cancelAtPeriodEnd: boolean;
  paymentMethod: PaymentMethodSummary | null;
  otherActiveSubscriptionIds: readonly string[];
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

export type CreateSetupSessionResult = {
  url: string;
  externalSessionId: string;
  expiresAt: Date | null;
};

export type CreatePortalSessionInput = {
  billingAccountId: string;
  returnUrl: string;
};

export type CreatePortalSessionResult = {
  url: string;
};

export type CancelBillingAccountInput = {
  billingAccountId: string;
  externalSubscriptionId: string | null;
};

export type FetchBillingAccountStateInput = {
  billingAccountId: string;
};

export type BillingUsageEventInput = {
  idempotencyKey: string;
  billingAccountId: string;
  meterName: string;
  value: number;
  occurredAt: Date;
  metadata?: Record<string, string | number | boolean>;
};

export type RejectedUsageEvent = {
  idempotencyKey: string;
  reason: string;
  retryable: boolean;
};

export type IngestUsageEventsResult = {
  accepted: number;
  rejected: RejectedUsageEvent[];
};

export type ParseWebhookInput = {
  rawBody: string;
  headers: Headers;
};

/** The customer whose billing state the webhook says has changed, or null when it changes none. */
export type ParseWebhookResult = {
  externalCustomerId: string | null;
};

export type BillingClient = {
  readonly provider: BillingProvider;
  ensureCustomer: (input: EnsureCustomerInput) => Promise<EnsureCustomerResult>;
  updateCustomer: (input: UpdateCustomerInput) => Promise<void>;
  createSetupSession: (input: CreateSetupSessionInput) => Promise<CreateSetupSessionResult>;
  createPortalSession: (input: CreatePortalSessionInput) => Promise<CreatePortalSessionResult>;
  cancelBillingAccount: (input: CancelBillingAccountInput) => Promise<void>;
  fetchBillingAccountState: (input: FetchBillingAccountStateInput) => Promise<BillingAccountState>;
  ingestUsageEvents: (
    events: readonly BillingUsageEventInput[],
  ) => Promise<IngestUsageEventsResult>;
  parseWebhook: (input: ParseWebhookInput) => ParseWebhookResult;
};
