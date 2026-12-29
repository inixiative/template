/**
 * @atlas
 * @kind component, componentSection
 * @partOf feature:email
 * @uses primitive:ui
 */
import type { EmailOwnerModel } from '@template/db/generated/client/enums';
import { emailOwnerHasOptionalChildInheritance } from '@template/shared/email';
import type { EmailEditorMode } from '@template/ui/components/email/EmailEditorControls';
import { Badge, FormErrorAlert } from '@template/ui/components/primitives';
import { describeError } from '@template/ui/lib/describeError';
import { ownerModelLabel } from '@template/ui/lib/ownerModelLabel';
import { cn } from '@template/ui/lib/utils';
import type * as React from 'react';

export type EmailEditorHeaderProps = {
  heading: string;
  headingClassName?: string;
  mode: EmailEditorMode;
  isDirty: boolean;
  record?: {
    ownerModel: EmailOwnerModel;
    inheritToSpaces: boolean;
  };
  isOwned?: boolean;
  meta?: React.ReactNode;
  controls?: React.ReactNode;
  error?: unknown;
};

export const EmailEditorHeader = ({
  heading,
  headingClassName,
  mode,
  isDirty,
  record,
  isOwned = false,
  meta,
  controls,
  error,
}: EmailEditorHeaderProps) => (
  <div className="min-w-0 space-y-3 px-6 py-4">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0 space-y-1.5">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className={cn('truncate text-xl font-semibold tracking-tight', headingClassName)}>
            {heading}
          </h2>
          {isDirty && <Badge tone="warning">Unsaved</Badge>}
          {mode === 'view' && <Badge tone="muted">Read only</Badge>}
          {mode === 'override' && <Badge tone="primary">Customizing override</Badge>}
        </div>
        {record && (
          <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
            {meta}
            {!isOwned && (
              <Badge tone="muted">
                Inherited · {ownerModelLabel(record.ownerModel) ?? record.ownerModel}
              </Badge>
            )}
            {emailOwnerHasOptionalChildInheritance(record.ownerModel) && mode === 'view' && (
              <Badge tone="muted">
                {record.inheritToSpaces ? 'Inherited by spaces' : 'Organization only'}
              </Badge>
            )}
          </div>
        )}
      </div>
      {controls}
    </div>
    {error ? <FormErrorAlert message={describeError(error).message} /> : null}
  </div>
);
