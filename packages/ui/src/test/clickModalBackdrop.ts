/**
 * @atlas
 * @kind utils
 * @partOf primitive:ui
 * @uses none
 */
import { fireEvent } from '@testing-library/react';

export const clickModalBackdrop = () => {
  const backdrop = document.querySelector('[data-backdrop]');
  if (!backdrop) throw new Error('No open modal');
  fireEvent.mouseDown(backdrop);
  fireEvent.click(backdrop);
};
