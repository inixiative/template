/**
 * @atlas
 * @kind type
 * @partOf primitive:ui
 * @uses none
 */
import { createContext } from 'react';

export const ConfirmationAnswerContext = createContext<(isConfirmed: boolean) => void>(() => {
  throw new Error('A confirmation is shown by passing it to a Button or to useConfirmation');
});
