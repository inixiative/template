/**
 * @atlas
 * @kind test
 * @partOf primitive:ui
 * @uses none
 */
import { fireEvent, screen } from '@testing-library/react';

export const pickSearchableOption = async (label: string, option: string) => {
  fireEvent.click(screen.getByLabelText(label));
  fireEvent.click(await screen.findByRole('option', { name: option }));
};
