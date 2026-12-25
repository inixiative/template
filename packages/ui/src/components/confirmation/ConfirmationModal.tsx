/**
 * @atlas
 * @kind component
 * @partOf primitive:ui
 * @uses none
 */
import { useAppStore } from '@template/ui/store';
import { Fragment } from 'react';

export const ConfirmationModal = () => {
  const confirmation = useAppStore((state) => state.ui.confirmation);
  return confirmation && <Fragment key={confirmation.askedAt}>{confirmation.question}</Fragment>;
};
