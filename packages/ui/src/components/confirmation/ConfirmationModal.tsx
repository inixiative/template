/**
 * @atlas
 * @kind component, componentShell
 * @partOf primitive:ui
 * @uses none
 */
import { useAppStore } from '@template/ui/store';
import { Fragment } from 'react';

export const ConfirmationModal = () => {
  const pendingConfirmation = useAppStore((state) => state.ui.pendingConfirmation);
  if (!pendingConfirmation) return null;
  return <Fragment key={pendingConfirmation.askedAt}>{pendingConfirmation.confirmation}</Fragment>;
};
