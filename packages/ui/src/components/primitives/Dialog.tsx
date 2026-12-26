/**
 * @atlas
 * @kind component, componentPrimitive
 * @partOf primitive:ui
 * @uses none
 */
import * as Ariakit from '@ariakit/react';
import { Icon } from '@iconify/react';
import { TOASTER_SELECTOR } from '@template/ui/components/utility/Toaster';
import { cn } from '@template/ui/lib/utils';
import { type ReactNode, type RefObject, useRef } from 'react';

export type DialogSize = 'small' | 'large';
export type DialogPlacement = 'center' | 'right';

export type DialogProps = {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  role?: 'dialog' | 'alertdialog';
  closeButton?: { label: string; onClick: () => void };
  dismissOnBackdrop?: boolean;
  isSaving?: boolean;
  size?: DialogSize;
  placement?: DialogPlacement;
  finalFocus?: RefObject<HTMLElement | null>;
  children: ReactNode;
  className?: string;
};

const sizeClasses: Record<DialogSize, string> = {
  small: 'max-w-md',
  large: 'max-w-3xl',
};

const placementClasses: Record<DialogPlacement, string> = {
  center: 'inset-4 m-auto h-fit max-h-[90vh] rounded-lg',
  right: 'inset-y-0 right-0 w-96 border-l',
};

export const Dialog = ({
  isOpen,
  onClose,
  title,
  role = 'dialog',
  closeButton,
  dismissOnBackdrop = true,
  isSaving = false,
  size = 'small',
  placement = 'center',
  finalFocus,
  children,
  className,
}: DialogProps) => {
  const dialogRef = useRef<HTMLDivElement>(null);

  const focusDialogUnlessFocusIsInside = () => {
    const dialog = dialogRef.current;
    if (!dialog?.contains(document.activeElement)) dialog?.focus();
    return false;
  };

  return (
    <Ariakit.Dialog
      ref={dialogRef}
      role={role}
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
        <Ariakit.DialogHeading className="text-lg font-semibold">{title}</Ariakit.DialogHeading>
        <button
          type="button"
          onClick={closeButton?.onClick ?? (() => onClose())}
          disabled={isSaving}
          className={cn(
            'p-2 hover:bg-accent rounded-md transition-colors',
            closeButton && 'text-sm font-medium',
          )}
          aria-label={closeButton?.label ?? 'Close'}
        >
          {closeButton?.label ?? <Icon icon="lucide:x" className="h-5 w-5" />}
        </button>
      </div>
      <div className="flex-1 overflow-y-auto p-6">{children}</div>
    </Ariakit.Dialog>
  );
};
