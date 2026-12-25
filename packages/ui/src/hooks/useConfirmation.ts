/**
 * @atlas
 * @kind hook
 * @partOf primitive:ui
 * @uses none
 */
import {
  ConfirmationContext,
  type PendingConfirmation,
} from '@template/ui/components/confirmation/ConfirmationContext';
import { type ReactElement, useCallback, useContext, useEffect, useRef } from 'react';

export const useConfirmation = () => {
  const setPendingConfirmation = useContext(ConfirmationContext);
  const ownConfirmationRef = useRef<PendingConfirmation | null>(null);

  // why: a confirmation must not outlive the page that asked, or "Delete" still works after going back.
  useEffect(
    () => () => {
      const ownConfirmation = ownConfirmationRef.current;
      if (!ownConfirmation) return;
      setPendingConfirmation((current) => (current === ownConfirmation ? null : current));
    },
    [setPendingConfirmation],
  );

  const confirm = useCallback(
    (confirmation: ReactElement) =>
      new Promise<boolean>((answer) => {
        ownConfirmationRef.current = { confirmation, askedAt: performance.now(), answer };
        setPendingConfirmation(ownConfirmationRef.current);
      }),
    [setPendingConfirmation],
  );

  return { confirm };
};
