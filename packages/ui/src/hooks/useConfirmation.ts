/**
 * @atlas
 * @kind hook
 * @partOf primitive:ui
 * @uses none
 */
import {
  ConfirmationContext,
  type ConfirmationState,
} from '@template/ui/components/primitives/ConfirmationContext';
import { useContext } from 'react';

export const useConfirmation = (): ConfirmationState => {
  const state = useContext(ConfirmationContext);
  if (!state) throw new Error('useConfirmation must be used inside a ConfirmationDialogProvider');
  return state;
};
