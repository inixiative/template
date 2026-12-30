/**
 * @atlas
 * @kind component, componentPrimitive
 * @partOf primitive:ui
 * @uses none
 */
import { Button } from '@template/ui/components/primitives/Button';
import { EditorHistoryControls } from '@template/ui/components/primitives/EditorHistoryControls';
import type { EditorHandle } from '@template/ui/hooks/useEditor';
import { cn } from '@template/ui/lib/utils';
import type { ReactNode } from 'react';

export type EditorControlsProps = {
  editor: Pick<
    EditorHandle<unknown>,
    'isDirty' | 'canUndo' | 'canRedo' | 'undo' | 'redo' | 'reset' | 'remove'
  >;
  submitLabel: string;
  submittingLabel?: string;
  cancelLabel?: string;
  isPending?: boolean;
  canSave?: boolean;
  showReset?: boolean;
  onCancel?: () => void;
  onSubmit?: () => void;
  leading?: ReactNode;
  className?: string;
};

export const EditorControls = ({
  editor,
  submitLabel,
  submittingLabel = 'Saving…',
  cancelLabel = 'Cancel',
  isPending = false,
  canSave = editor.isDirty,
  showReset = true,
  onCancel,
  onSubmit,
  leading,
  className,
}: EditorControlsProps) => {
  return (
    <div className={cn('flex flex-wrap items-center justify-between gap-2', className)}>
      <div className="flex flex-wrap items-center gap-2">
        <EditorHistoryControls editor={editor} showReset={showReset} />
        {leading}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {onCancel ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={isPending}
            onClick={() => {
              editor.remove();
              onCancel();
            }}
          >
            {cancelLabel}
          </Button>
        ) : null}
        <Button
          type={onSubmit ? 'button' : 'submit'}
          size="sm"
          disabled={!canSave || isPending}
          onClick={onSubmit}
        >
          {isPending ? submittingLabel : submitLabel}
        </Button>
      </div>
    </div>
  );
};
