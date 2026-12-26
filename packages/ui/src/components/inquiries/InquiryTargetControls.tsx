/**
 * @atlas
 * @kind component, componentSection
 * @partOf primitive:ui
 * @uses primitive:sdk
 */
import type { InquiryItem } from '@template/sdk';
import { Button } from '@template/ui/components/primitives/Button';
import { useResolveInquiryMutation } from '@template/ui/hooks/inquiry';
import { useCanActOnInquiry } from '@template/ui/hooks/useCanActOnInquiry';
import { inquiryTypeComponentsFor, isInquiryClosedOrExpired } from '@template/ui/lib/inquiries';
import { useState } from 'react';

type InquiryTargetControlsProps = {
  inquiry: InquiryItem;
  size?: 'sm' | 'default' | 'lg';
};

export const InquiryTargetControls = ({ inquiry, size = 'sm' }: InquiryTargetControlsProps) => {
  const resolveMutation = useResolveInquiryMutation();
  const hasPermission = useCanActOnInquiry(inquiry, 'resolve', 'target');
  // Submit the version that was reviewed even if the inbox refetches while the dialog is open.
  const [inquiryUnderReview, setInquiryUnderReview] = useState<InquiryItem | null>(null);

  const isTerminal = isInquiryClosedOrExpired(inquiry);
  const canResolve =
    !isTerminal && (inquiry.status === 'sent' || inquiry.status === 'changesRequested');
  const isPersistedInquiry = !!inquiry.id && inquiry.id !== '__optimistic__';

  const entry = inquiryTypeComponentsFor(inquiry.type);
  const Review = entry?.target?.review;

  return (
    <div className="flex justify-end gap-2">
      {Review && (
        <Button
          variant="outline"
          size={size}
          show={canResolve}
          disabled={!isPersistedInquiry || !hasPermission}
          onClick={() => setInquiryUnderReview(inquiry)}
        >
          Review
        </Button>
      )}
      <Button
        variant="outline"
        size={size}
        show={canResolve && (!Review || entry?.target?.canApproveWithoutReview === true)}
        disabled={!isPersistedInquiry || !hasPermission}
        onClick={() => resolveMutation.mutate({ inquiry, status: 'approved' })}
      >
        Approve
      </Button>
      <Button
        variant="outline"
        size={size}
        show={canResolve}
        disabled={!isPersistedInquiry || !hasPermission}
        onClick={() => resolveMutation.mutate({ inquiry, status: 'denied' })}
      >
        Decline
      </Button>
      {Review && inquiryUnderReview && (
        <Review inquiry={inquiryUnderReview} onClose={() => setInquiryUnderReview(null)} />
      )}
    </div>
  );
};
