/**
 * @atlas
 * @kind component
 * @partOf primitive:ui
 * @uses none
 */
import { Dialog, DialogHeading } from '@ariakit/react';
import { Icon } from '@iconify/react';
import { TOASTER_SELECTOR } from '@template/ui/components/utility/Toaster';
import { useActiveFlow } from '@template/ui/hooks/flow/useActiveFlow';
import { currentLocation } from '@template/ui/lib/currentLocation';
import { navigateToNextFlowStep } from '@template/ui/lib/flows/navigateToNextFlowStep';
import { nextFlowStepLink } from '@template/ui/lib/flows/nextFlowStepLink';
import { cn } from '@template/ui/lib/utils';
import { type RefObject, useRef } from 'react';

export type ModalSize = 'small' | 'large';
export type ModalPlacement = 'center' | 'right';

export type ModalProps = {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  dismissOnBackdrop?: boolean;
  isSaving?: boolean;
  size?: ModalSize;
  placement?: ModalPlacement;
  finalFocus?: RefObject<HTMLElement | null>;
  children: React.ReactNode;
  className?: string;
};

const sizeClasses: Record<ModalSize, string> = {
  small: 'max-w-md',
  large: 'max-w-3xl',
};

const placementClasses: Record<ModalPlacement, string> = {
  center: 'inset-4 m-auto h-fit max-h-[90vh] rounded-lg',
  right: 'inset-y-0 right-0 w-96 border-l',
};

export const Modal = ({
  isOpen,
  onClose,
  title,
  dismissOnBackdrop = true,
  isSaving = false,
  size = 'small',
  placement = 'center',
  finalFocus,
  children,
  className,
}: ModalProps) => {
  const dialogRef = useRef<HTMLDivElement>(null);
  const flow = useActiveFlow();
  const next = flow && nextFlowStepLink(flow, currentLocation().pathname);
  const continueLabel = next?.label ?? null;
  const closeAndContinue = () => {
    onClose();
    if (next) navigateToNextFlowStep(next);
  };

  const focusDialogUnlessFocusIsInside = () => {
    const dialog = dialogRef.current;
    if (!dialog?.contains(document.activeElement)) dialog?.focus();
    return false;
  };

  return (
    <Dialog
      ref={dialogRef}
      open={isOpen}
      onClose={() => onClose()}
      unmountOnHide
      autoFocusOnShow={focusDialogUnlessFocusIsInside}
      finalFocus={finalFocus}
      hideOnEscape={!isSaving}
      hideOnInteractOutside={dismissOnBackdrop && !isSaving}
      getPersistentElements={() => document.querySelectorAll(TOASTER_SELECTOR)}
      backdrop={<div className="bg-black/50" />}
      className={cn(
        'fixed z-50 flex flex-col overflow-hidden bg-background shadow-lg outline-none',
        placement === 'center' && sizeClasses[size],
        placementClasses[placement],
        className,
      )}
    >
      <div className="flex items-center justify-between p-4 border-b">
        <DialogHeading className="text-lg font-semibold">{title}</DialogHeading>
        <button
          type="button"
          onClick={closeAndContinue}
          disabled={isSaving}
          className={cn(
            'p-2 hover:bg-accent rounded-md transition-colors',
            continueLabel && 'text-sm font-medium',
          )}
          aria-label={continueLabel ?? 'Close'}
        >
          {continueLabel ?? <Icon icon="lucide:x" className="h-5 w-5" />}
        </button>
      </div>
      <div className="flex-1 overflow-y-auto p-6">{children}</div>
    </Dialog>
  );
};
