/**
 * @atlas
 * @kind component
 * @partOf feature:billing, primitive:ui
 * @uses primitive:sdk
 */
import type { BillingAccountReadResponse } from '@template/sdk';
import { Badge, type BadgeTone } from '@template/ui/components/primitives/Badge';
import { lowerCase } from 'es-toolkit';

type BillingAccountStatus = BillingAccountReadResponse['data']['status'];

const billingAccountStatusTones: Record<BillingAccountStatus, BadgeTone> = {
  incomplete: 'muted',
  active: 'success',
  pastDue: 'warning',
  expired: 'destructive',
  canceled: 'muted',
};

export type BillingAccountStatusBadgeProps = { status: BillingAccountStatus };

export const BillingAccountStatusBadge = ({ status }: BillingAccountStatusBadgeProps) => (
  <Badge tone={billingAccountStatusTones[status]} className="capitalize">
    {lowerCase(status)}
  </Badge>
);
