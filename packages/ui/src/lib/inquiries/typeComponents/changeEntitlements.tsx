/**
 * @atlas
 * @kind component, componentSection
 * @partOf primitive:ui
 * @uses primitive:sdk
 */

import type { EntitlementInput } from '@template/db';
import type { InquiryItem } from '@template/sdk';
import { Modal } from '@template/ui/components/layout/Modal';
import { Button } from '@template/ui/components/primitives/Button';
import { Checkbox } from '@template/ui/components/primitives/Checkbox';
import { useResolveInquiryMutation } from '@template/ui/hooks/inquiry';
import { describeError } from '@template/ui/lib/describeError';
import { inquiryPartyDisplayName } from '@template/ui/lib/inquiries/inquiryPartyDisplayName';
import type { InquiryTypeComponents } from '@template/ui/lib/inquiries/typeComponents/types';
import { useState } from 'react';

const ReviewPermissions = ({ inquiry, onClose }: { inquiry: InquiryItem; onClose: () => void }) => {
  const resolveMutation = useResolveInquiryMutation();
  const content = inquiry.content as { add?: EntitlementInput[]; remove?: string[] } | null;
  const { add = [], remove = [] } = content ?? {};
  const [excluded, setExcluded] = useState<string[]>([]);
  const isSelected = (key: string) => !excluded.includes(key);
  const toggleSelection = (key: string) =>
    setExcluded((previous) =>
      previous.includes(key) ? previous.filter((item) => item !== key) : [...previous, key],
    );
  const resolution = {
    add: add.filter((_, index) => isSelected(`add-${index}`)),
    remove: remove.filter((id) => isSelected(`remove-${id}`)),
  };
  return (
    <Modal isOpen onClose={onClose} title="Review permission changes">
      <div className="space-y-4">
        <p>
          {inquiryPartyDisplayName(inquiry, 'source')} requested changes to {inquiry.targetModel}{' '}
          <strong>{inquiryPartyDisplayName(inquiry, 'target')}</strong>.
        </p>
        {add.map((row, index) => (
          <Checkbox
            key={JSON.stringify(row)}
            labelClassName="flex items-start gap-3 rounded-md border p-3"
            checked={isSelected(`add-${index}`)}
            onChange={() => toggleSelection(`add-${index}`)}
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
        ))}
        {remove.map((id) => (
          <Checkbox
            key={id}
            labelClassName="flex items-start gap-3 rounded-md border p-3"
            checked={isSelected(`remove-${id}`)}
            onChange={() => toggleSelection(`remove-${id}`)}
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
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            disabled={
              resolveMutation.isPending || (!resolution.add.length && !resolution.remove.length)
            }
            onClick={() =>
              resolveMutation.mutate(
                { inquiry, status: 'approved', resolution },
                { onSuccess: onClose },
              )
            }
          >
            Approve selected
          </Button>
        </div>
      </div>
    </Modal>
  );
};

export const changeEntitlementsComponents: InquiryTypeComponents = {
  label: 'Permission Request',
  target: { review: ReviewPermissions },
};
