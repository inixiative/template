/**
 * @atlas
 * @kind type
 * @partOf primitive:ui
 * @uses none
 */

import type { ModalSize } from '@template/ui/components/layout/Modal';
import type { ConfirmationDialogVariant } from '@template/ui/components/primitives/ConfirmationDialog';
import { createContext, type ReactNode } from 'react';

export type ConfirmationOptions = {
  title: string;
  description: ReactNode;
  children?: ReactNode;
  confirmText?: string;
  cancelText?: string;
  variant?: ConfirmationDialogVariant;
  size?: ModalSize;
};

export type ConfirmationState = {
  confirm: (options: ConfirmationOptions) => Promise<boolean>;
};

export const ConfirmationContext = createContext<ConfirmationState | null>(null);
