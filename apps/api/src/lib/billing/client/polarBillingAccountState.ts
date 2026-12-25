/**
 * @atlas
 * @kind utils
 * @partOf infrastructure:billing
 * @uses none
 */
import { BillingAccountStatus } from '@template/db/generated/client/enums';
import { orderBy } from 'es-toolkit';
import type { PolarPaymentMethod, PolarSubscription } from '#/lib/billing/client/polarOperations';
import type { BillingAccountState, PaymentMethodSummary } from '#/lib/billing/types';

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
  const [primary] = orderBy(
    subscriptions,
    [
      (subscription) => MOST_USABLE_STATUS_FIRST.indexOf(statusOf(subscription)),
      (subscription) => dateOf(subscription.current_period_end)?.getTime() ?? 0,
    ],
    ['asc', 'desc'],
  );

  return {
    externalCustomerId,
    status: primary ? statusOf(primary) : BillingAccountStatus.incomplete,
    currentPeriodStart: dateOf(primary?.current_period_start),
    currentPeriodEnd: dateOf(primary?.current_period_end),
    cancelAtPeriodEnd: primary?.cancel_at_period_end ?? false,
    paymentMethod: paymentMethodSummaryOf(
      paymentMethods.find(({ is_default: isDefault }) => isDefault),
    ),
  };
};
