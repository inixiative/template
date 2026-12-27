/**
 * @atlas
 * @kind utils
 * @partOf primitive:ui
 * @uses none
 */
import { fireEvent, screen, within } from '@testing-library/react';

export const answerConfirmation = async (buttonName: string) => {
  const confirmation = await screen.findByRole('alertdialog');
  fireEvent.click(within(confirmation).getByRole('button', { name: buttonName }));
};
