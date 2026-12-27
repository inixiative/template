/**
 * @atlas
 * @kind hook
 * @partOf primitive:ui
 * @uses none
 */
import { useAppStore } from '@template/ui/store';
import type { PendingConfirmation } from '@template/ui/store/types/ui';
import { type ReactElement, useCallback, useEffect, useRef } from 'react';

export const useConfirmation = () => {
  const ownPendingConfirmationRef = useRef<PendingConfirmation | null>(null);

  // why: a confirmation must not outlive the page that asked, or "Delete" still works after going back.
  useEffect(
    () => () => {
      const { pendingConfirmation, answerConfirmation } = useAppStore.getState().ui;
      if (pendingConfirmation && pendingConfirmation === ownPendingConfirmationRef.current)
        answerConfirmation(false);
    },
    [],
  );

  const confirm = useCallback((confirmation: ReactElement) => {
    const answer = useAppStore.getState().ui.confirm(confirmation);
    ownPendingConfirmationRef.current = useAppStore.getState().ui.pendingConfirmation;
    return answer;
  }, []);

  return { confirm };
};
