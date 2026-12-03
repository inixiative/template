/**
 * @atlas
 * @kind component
 * @partOf primitive:ui
 * @uses none
 */
import { Modal, type ModalSize } from '@template/ui/components/layout/Modal';
import { Button } from '@template/ui/components/primitives/Button';
import { Spinner } from '@template/ui/components/primitives/Spinner';
import type * as React from 'react';

export type ConfirmationDialogVariant = 'default' | 'destructive';

export type ConfirmationDialogProps = {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void | Promise<void>;
  title: string;
  description: React.ReactNode;
  children?: React.ReactNode;
  confirmText?: string;
  cancelText?: string;
  isLoading?: boolean | string;
  variant?: ConfirmationDialogVariant;
  size?: ModalSize;
};

export const ConfirmationDialog = ({
  open,
  onClose,
  onConfirm,
  title,
  description,
  children,
  confirmText = 'Confirm',
  cancelText = 'Cancel',
  isLoading = false,
  variant = 'default',
  size = 'small',
}: ConfirmationDialogProps) => {
  const isBusy = Boolean(isLoading);
  const busyText = typeof isLoading === 'string' ? isLoading : 'Working…';
  const closeUnlessBusy = () => {
    if (!isBusy) onClose();
  };

  return (
    <Modal
      open={open}
      onClose={closeUnlessBusy}
      title={title}
      size={size}
      dismissOnBackdrop={!isBusy}
    >
      <div data-slot="confirmation-dialog" className="space-y-4">
        <div className="text-sm text-muted-foreground">{description}</div>
        {children}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" disabled={isBusy} onClick={onClose}>
            {cancelText}
          </Button>
          <Button
            type="button"
            variant={variant === 'destructive' ? 'destructive' : 'default'}
            disabled={isBusy}
            onClick={onConfirm}
          >
            {isBusy ? (
              <span className="inline-flex items-center gap-2">
                <Spinner size="sm" label={busyText} className="text-current" />
                {busyText}
              </span>
            ) : (
              confirmText
            )}
          </Button>
        </div>
      </div>
    </Modal>
  );
};
