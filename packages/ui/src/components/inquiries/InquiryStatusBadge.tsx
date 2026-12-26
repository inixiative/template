/**
 * @atlas
 * @kind component, componentSection
 * @partOf primitive:ui
 * @uses primitive:sdk
 */
import type { InquiryItem } from '@template/sdk';
import { Badge, type BadgeTone } from '@template/ui/components/primitives/Badge';
import type { InquiryStatus } from '@template/ui/lib/inquiries/queryKeys';

const inquiryStatusTones: Record<InquiryStatus | 'expired', BadgeTone> = {
  draft: 'muted',
  sent: 'primary',
  changesRequested: 'warning',
  approved: 'success',
  denied: 'destructive',
  canceled: 'muted',
  expired: 'muted',
};

export type InquiryStatusBadgeProps = {
  inquiry: Pick<InquiryItem, 'status' | 'expiresAt'>;
};

export const InquiryStatusBadge = ({ inquiry }: InquiryStatusBadgeProps) => {
  const isExpired = Boolean(inquiry.expiresAt && new Date(inquiry.expiresAt) < new Date());
  const status = isExpired ? 'expired' : inquiry.status;
  return (
    <Badge tone={inquiryStatusTones[status]} className="capitalize">
      {status}
    </Badge>
  );
};
