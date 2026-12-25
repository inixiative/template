/**
 * @atlas
 * @kind component
 * @partOf primitive:ui
 * @uses none
 */
import { ConfirmationAnswerContext } from '@template/ui/components/confirmation/ConfirmationAnswerContext';
import {
  ConfirmationContext,
  type PendingConfirmation,
} from '@template/ui/components/confirmation/ConfirmationContext';
import { type ReactNode, useEffect, useState } from 'react';

export const ConfirmationProvider = ({ children }: { children: ReactNode }) => {
  const [pendingConfirmation, setPendingConfirmation] = useState<PendingConfirmation | null>(null);
  useEffect(() => () => pendingConfirmation?.answer(false), [pendingConfirmation]);

  const answerAndClose = (isConfirmed: boolean) => {
    pendingConfirmation?.answer(isConfirmed);
    setPendingConfirmation(null);
  };

  return (
    <ConfirmationContext.Provider value={setPendingConfirmation}>
      {children}
      <ConfirmationAnswerContext.Provider key={pendingConfirmation?.askedAt} value={answerAndClose}>
        {pendingConfirmation?.confirmation}
      </ConfirmationAnswerContext.Provider>
    </ConfirmationContext.Provider>
  );
};
