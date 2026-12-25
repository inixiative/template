/**
 * @atlas
 * @kind utils
 * @partOf infrastructure:billing
 * @uses none
 */
import { BillingAccountStatus } from '@template/db/generated/client/enums';
import { orderBy } from 'es-toolkit';
import type { BillingAccountState, PaymentMethodSummary } from '#/lib/billing/types';

export type PolarSubscription = {
  id: string;
  status: string;
  current_period_start?: string | null;
  current_period_end?: string | null;
  cancel_at_period_end?: boolean;
};

export type PolarPaymentMethod = {
  type: string;
  is_default: boolean;
  method_metadata?: {
    brand?: string | null;
    last4?: string | null;
    exp_month?: number | null;
    exp_year?: number | null;
  };
};

const STATUS_BY_POLAR_STATUS: Record<string, BillingAccountStatus> = {
  incomplete: BillingAccountStatus.incomplete,
  trialing: BillingAccountStatus.active,
  active: BillingAccountStatus.active,
  past_due: BillingAccountStatus.pastDue,
  incomplete_expired: BillingAccountStatus.expired,
  unpaid: BillingAccountStatus.expired,
  paused: BillingAccountStatus.expired,
  trial_ended: BillingAccountStatus.expired,
  canceled: BillingAccountStatus.canceled,
};

const MOST_USABLE_STATUS_FIRST: BillingAccountStatus[] = [
  BillingAccountStatus.active,
  BillingAccountStatus.pastDue,
  BillingAccountStatus.incomplete,
  BillingAccountStatus.expired,
  BillingAccountStatus.canceled,
];

const statusOf = ({ status }: PolarSubscription): BillingAccountStatus => {
  const mapped = STATUS_BY_POLAR_STATUS[status];
  if (!mapped) throw new Error(`Unknown Polar subscription status '${status}'`);
  return mapped;
};

const dateOf = (value: string | null | undefined): Date | null => (value ? new Date(value) : null);

const paymentMethodSummaryOf = (
  paymentMethod: PolarPaymentMethod | undefined,
): PaymentMethodSummary | null => {
  if (!paymentMethod) return null;
  const { type, method_metadata: metadata } = paymentMethod;
  return {
    type,
    brand: metadata?.brand ?? null,
    last4: metadata?.last4 ?? null,
    expMonth: metadata?.exp_month ?? null,
    expYear: metadata?.exp_year ?? null,
  };
};

export const polarBillingAccountState = (
  externalCustomerId: string | null,
  subscriptions: readonly PolarSubscription[],
  paymentMethods: readonly PolarPaymentMethod[],
): BillingAccountState => {
  const [primary, ...others] = orderBy(
    subscriptions,
    [
      (subscription) => MOST_USABLE_STATUS_FIRST.indexOf(statusOf(subscription)),
      (subscription) => dateOf(subscription.current_period_end)?.getTime() ?? 0,
    ],
    ['asc', 'desc'],
  );

  return {
    externalCustomerId,
    externalSubscriptionId: primary?.id ?? null,
    status: primary ? statusOf(primary) : BillingAccountStatus.incomplete,
    currentPeriodStart: dateOf(primary?.current_period_start),
    currentPeriodEnd: dateOf(primary?.current_period_end),
    cancelAtPeriodEnd: primary?.cancel_at_period_end ?? false,
    paymentMethod: paymentMethodSummaryOf(
      paymentMethods.find(({ is_default: isDefault }) => isDefault),
    ),
    otherActiveSubscriptionIds: others
      .filter((subscription) => statusOf(subscription) === BillingAccountStatus.active)
      .map(({ id }) => id),
  };
};
