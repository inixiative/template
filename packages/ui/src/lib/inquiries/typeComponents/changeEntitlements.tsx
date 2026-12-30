/**
 * @atlas
 * @kind component, componentSection
 * @partOf primitive:ui
 * @uses primitive:sdk
 */

import type { EntitlementInput } from '@template/db';
import type { InquiryItem } from '@template/sdk';
import { Modal } from '@template/ui/components/layout/Modal';
import { Checkbox } from '@template/ui/components/primitives/Checkbox';
import { EditorControls } from '@template/ui/components/primitives/EditorControls';
import { useResolveInquiryMutation } from '@template/ui/hooks/inquiry';
import { useEditor } from '@template/ui/hooks/useEditor';
import { describeError } from '@template/ui/lib/describeError';
import { inquiryPartyDisplayName } from '@template/ui/lib/inquiries/inquiryPartyDisplayName';
import type { InquiryTypeComponents } from '@template/ui/lib/inquiries/typeComponents/types';
import { tenantContextToKey } from '@template/ui/lib/tenantContext';
import { editorEmptyDraft, inquiryResolutionKey, useAppStore } from '@template/ui/store';
import { useMemo } from 'react';

type EntitlementsResolution = {
  add: EntitlementInput[];
  remove: string[];
};

const ReviewPermissions = ({ inquiry, onClose }: { inquiry: InquiryItem; onClose: () => void }) => {
  const resolveMutation = useResolveInquiryMutation();
  const authUserId = useAppStore((state) => state.auth.user?.id ?? null);
  const context = useAppStore((state) => state.tenant.context);
  const ownerKey = tenantContextToKey(context, authUserId);
  const content = inquiry.content as { add?: EntitlementInput[]; remove?: string[] } | null;
  const add = useMemo(() => content?.add ?? [], [content?.add]);
  const remove = useMemo(() => content?.remove ?? [], [content?.remove]);
  const baseline = useMemo(
    () =>
      editorEmptyDraft(
        'inquiryResolution',
        { expectedUpdatedAt: inquiry.updatedAt },
        { resolution: { add, remove } },
      ),
    [inquiry.updatedAt, add, remove],
  );
  const key = inquiryResolutionKey(ownerKey, inquiry);
  const editor = useEditor('inquiryResolution', key, baseline);
  const resolution = (editor.value.resolution ?? { add, remove }) as EntitlementsResolution;
  const selectedAddKeys = useMemo(
    () => new Set(resolution.add.map((row) => JSON.stringify(row))),
    [resolution.add],
  );
  const selectedRemoveIds = useMemo(() => new Set(resolution.remove), [resolution.remove]);

  const toggleAdd = (rowKey: string) => {
    const nextAdd = selectedAddKeys.has(rowKey)
      ? resolution.add.filter((item) => JSON.stringify(item) !== rowKey)
      : add.filter((item) => {
          const itemKey = JSON.stringify(item);
          return itemKey === rowKey || selectedAddKeys.has(itemKey);
        });
    editor.update({ resolution: { add: nextAdd, remove: resolution.remove } }, { commit: true });
  };

  const toggleRemove = (id: string) => {
    const nextRemove = selectedRemoveIds.has(id)
      ? resolution.remove.filter((item) => item !== id)
      : remove.filter((item) => item === id || selectedRemoveIds.has(item));
    editor.update({ resolution: { add: resolution.add, remove: nextRemove } }, { commit: true });
  };

  return (
    <Modal
      isOpen
      onClose={onClose}
      isSaving={resolveMutation.isPending}
      title="Review permission changes"
    >
      <div className="space-y-4">
        <p>
          {inquiryPartyDisplayName(inquiry, 'source')} requested changes to {inquiry.targetModel}{' '}
          <strong>{inquiryPartyDisplayName(inquiry, 'target')}</strong>.
        </p>
        {add.map((row) => {
          const rowKey = JSON.stringify(row);
          return (
            <Checkbox
              key={rowKey}
              labelClassName="flex items-start gap-3 rounded-md border p-3"
              checked={selectedAddKeys.has(rowKey)}
              onChange={() => toggleAdd(rowKey)}
            >
              <span className="min-w-0 space-y-1">
                <strong>
                  Grant {row.actions.join(', ')} on {row.resource}
                </strong>
                <span className="block break-all text-sm">
                  From {row.sourceModel} {row.sourceId} {row.sourcePath}
                </span>
                {row.where && (
                  <code className="block whitespace-pre-wrap break-all text-xs">
                    {JSON.stringify(row.where, null, 2)}
                  </code>
                )}
              </span>
            </Checkbox>
          );
        })}
        {remove.map((id) => (
          <Checkbox
            key={id}
            labelClassName="flex items-start gap-3 rounded-md border p-3"
            checked={selectedRemoveIds.has(id)}
            onChange={() => toggleRemove(id)}
          >
            <span className="break-all">
              Remove entitlement <code>{id}</code>
            </span>
          </Checkbox>
        ))}
        {resolveMutation.error && (
          <p role="alert" className="text-sm text-destructive">
            {describeError(resolveMutation.error).message}
          </p>
        )}
        <EditorControls
          editor={editor}
          showReset={false}
          submitLabel="Approve selected"
          submittingLabel="Approving…"
          isPending={resolveMutation.isPending}
          canSave={Boolean(resolution.add.length || resolution.remove.length)}
          onCancel={onClose}
          onSubmit={() =>
            resolveMutation.mutate(
              {
                inquiry,
                status: 'approved',
                resolution,
                onSuccess: () => useAppStore.getState().editors.inquiryResolution.remove(key),
              },
              { onSuccess: onClose },
            )
          }
        />
      </div>
    </Modal>
  );
};

export const changeEntitlementsComponents: InquiryTypeComponents = {
  label: 'Permission Request',
  target: { review: ReviewPermissions },
};
