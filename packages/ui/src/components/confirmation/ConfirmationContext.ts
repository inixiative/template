/**
 * @atlas
 * @kind type
 * @partOf primitive:ui
 * @uses none
 */
import { createContext, type Dispatch, type ReactElement, type SetStateAction } from 'react';

export type PendingConfirmation = {
  confirmation: ReactElement;
  askedAt: number;
  answer: (isConfirmed: boolean) => void;
};

export const ConfirmationContext = createContext<
  Dispatch<SetStateAction<PendingConfirmation | null>>
>(() => {
  throw new Error('A confirmation needs a ConfirmationProvider above it');
});
