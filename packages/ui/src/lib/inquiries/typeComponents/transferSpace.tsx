/**
 * @atlas
 * @kind component, componentSection
 * @partOf primitive:ui
 * @uses primitive:sdk
 */
import type { InquiryItem } from '@template/sdk';
import { Modal } from '@template/ui/components/layout/Modal';
import { EditorControls } from '@template/ui/components/primitives/EditorControls';
import { Label } from '@template/ui/components/primitives/Label';
import { SlugInput } from '@template/ui/components/primitives/SlugInput';
import { useResolveInquiryMutation } from '@template/ui/hooks/inquiry';
import { useEditor } from '@template/ui/hooks/useEditor';
import { describeError } from '@template/ui/lib/describeError';
import type { InquiryTypeComponents } from '@template/ui/lib/inquiries/typeComponents/types';
import { tenantContextToKey } from '@template/ui/lib/tenantContext';
import { editorEmptyDraft, inquiryResolutionKey, useAppStore } from '@template/ui/store';
import { useMemo } from 'react';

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
  const authUserId = useAppStore((state) => state.auth.user?.id ?? null);
  const context = useAppStore((state) => state.tenant.context);
  const ownerKey = tenantContextToKey(context, authUserId);
  const baseline = useMemo(
    () =>
      editorEmptyDraft(
        'inquiryResolution',
        { expectedUpdatedAt: inquiry.updatedAt },
        { resolution: { slug: inquiry.sourceSpace?.slug ?? '' } },
      ),
    [inquiry.updatedAt, inquiry.sourceSpace?.slug],
  );
  const key = inquiryResolutionKey(ownerKey, inquiry);
  const editor = useEditor('inquiryResolution', key, baseline);
  const slug = ((editor.value.resolution ?? {}) as { slug?: string }).slug ?? '';

  const approve = (event: React.FormEvent) => {
    event.preventDefault();
    resolveMutation.mutate(
      {
        inquiry,
        status: 'approved',
        resolution: { slug },
        onSuccess: () => useAppStore.getState().editors.inquiryResolution.remove(key),
      },
      { onSuccess: onClose },
    );
  };

  return (
    <Modal
      isOpen
      onClose={onClose}
      isSaving={resolveMutation.isPending}
      title={`Accept ${inquiry.sourceSpace?.name ?? 'space'}`}
    >
      <form onSubmit={approve} className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor="transfer-slug">Slug in your organization</Label>
          <SlugInput
            id="transfer-slug"
            value={slug}
            onChange={(next) => editor.update({ resolution: { slug: next } })}
            className="font-mono text-sm"
          />
          {resolveMutation.error && (
            <p className="text-xs text-destructive">
              {describeError(resolveMutation.error).message}
            </p>
          )}
        </div>
        <EditorControls
          editor={editor}
          showReset={false}
          submitLabel="Approve"
          submittingLabel="Approving…"
          isPending={resolveMutation.isPending}
          canSave={Boolean(slug)}
          onCancel={onClose}
          className="pt-4"
        />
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
