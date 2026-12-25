/**
 * @atlas
 * @kind component
 * @partOf primitive:ui
 * @uses none
 */
import { Icon } from '@iconify/react';
import { useActiveFlow } from '@template/ui/hooks/flow/useActiveFlow';
import { currentLocation } from '@template/ui/lib/currentLocation';
import { navigateToNextFlowStep } from '@template/ui/lib/flows/navigateToNextFlowStep';
import { nextFlowStepLink } from '@template/ui/lib/flows/nextFlowStepLink';
import { cn } from '@template/ui/lib/utils';

export type ModalSize = 'small' | 'large';

export type ModalProps = {
  open?: boolean;
  isOpen?: boolean;
  onClose: () => void;
  dismissOnBackdrop?: boolean;
  isSaving?: boolean;
  size?: ModalSize;
  title?: string;
  children: React.ReactNode;
  className?: string;
};

export const Modal = ({
  open,
  isOpen,
  onClose,
  dismissOnBackdrop = true,
  isSaving = false,
  size = 'small',
  title,
  children,
  className,
}: ModalProps) => {
  const isModalOpen = open ?? isOpen ?? false;
  const flow = useActiveFlow();
  const next = flow && nextFlowStepLink(flow, currentLocation().pathname);
  const continueLabel = next?.label ?? null;
  const closeAndContinue = () => {
    onClose();
    if (next) navigateToNextFlowStep(next);
  };

  if (!isModalOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <button
        type="button"
        aria-label="Close modal"
        disabled={isSaving}
        className="absolute inset-0 bg-black/50"
        onClick={dismissOnBackdrop ? onClose : undefined}
      />
      <div
        role="dialog"
        aria-modal="true"
        className={cn(
          'relative bg-background rounded-lg shadow-lg max-h-[90vh] overflow-hidden flex flex-col',
          size === 'small' && 'w-full max-w-md',
          size === 'large' && 'w-full max-w-3xl',
          className,
        )}
        onKeyDown={(e) => {
          if (e.key === 'Escape' && !isSaving) {
            onClose();
          }
        }}
      >
        <div className="flex items-center justify-between p-4 border-b">
          {title && <h2 className="text-lg font-semibold">{title}</h2>}
          <button
            type="button"
            onClick={closeAndContinue}
            disabled={isSaving}
            className={cn(
              'p-2 hover:bg-accent rounded-md transition-colors',
              continueLabel && 'text-sm font-medium',
              !title && 'ml-auto',
            )}
            aria-label={continueLabel ?? 'Close modal'}
          >
            {continueLabel ?? <Icon icon="lucide:x" className="h-5 w-5" />}
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-6">{children}</div>
      </div>
    </div>
  );
};
