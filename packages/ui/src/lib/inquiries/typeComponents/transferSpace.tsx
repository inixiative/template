/**
 * @atlas
 * @kind component, componentSection
 * @partOf primitive:ui
 * @uses primitive:sdk
 */
import type { InquiryItem } from '@template/sdk';
import { Modal } from '@template/ui/components/layout/Modal';
import { Button } from '@template/ui/components/primitives/Button';
import { Label } from '@template/ui/components/primitives/Label';
import { SlugInput } from '@template/ui/components/primitives/SlugInput';
import { useResolveInquiryMutation } from '@template/ui/hooks/inquiry';
import { describeError } from '@template/ui/lib/describeError';
import type { InquiryTypeComponents } from '@template/ui/lib/inquiries/typeComponents/types';
import { useState } from 'react';

const TransferSourceSummary = ({ inquiry }: { inquiry: InquiryItem }) => (
  <span>{inquiry.targetOrganization?.name ?? '—'}</span>
);

const TransferTargetSummary = ({ inquiry }: { inquiry: InquiryItem }) => (
  <span>{inquiry.sourceSpace?.name ?? '—'}</span>
);

const TransferTargetReview = ({
  inquiry,
  onClose,
}: {
  inquiry: InquiryItem;
  onClose: () => void;
}) => {
  const resolveMutation = useResolveInquiryMutation();
  const [slug, setSlug] = useState(inquiry.sourceSpace?.slug ?? '');

  const approve = (e: React.FormEvent) => {
    e.preventDefault();
    resolveMutation.mutate(
      { inquiry, status: 'approved', resolution: { slug } },
      { onSuccess: onClose },
    );
  };

  return (
    <Modal isOpen onClose={onClose} title={`Accept ${inquiry.sourceSpace?.name ?? 'space'}`}>
      <form onSubmit={approve} className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor="transfer-slug">Slug in your organization</Label>
          <SlugInput
            id="transfer-slug"
            value={slug}
            onChange={setSlug}
            className="font-mono text-sm"
          />
          {resolveMutation.error && (
            <p className="text-xs text-destructive">
              {describeError(resolveMutation.error).message}
            </p>
          )}
        </div>
        <div className="flex justify-end gap-2 pt-4">
          <Button type="button" variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={!slug || resolveMutation.isPending}>
            Approve
          </Button>
        </div>
      </form>
    </Modal>
  );
};

export const transferSpaceComponents: InquiryTypeComponents = {
  label: 'Space Transfer',
  source: { summary: TransferSourceSummary },
  target: {
    summary: TransferTargetSummary,
    review: TransferTargetReview,
    canApproveWithoutReview: true,
  },
};
