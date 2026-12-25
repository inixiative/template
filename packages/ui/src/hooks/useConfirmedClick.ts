/**
 * @atlas
 * @kind hook
 * @partOf primitive:ui
 * @uses none
 */
import { useConfirmation } from '@template/ui/hooks/useConfirmation';
import type { MouseEvent, MouseEventHandler, ReactElement } from 'react';

export type ConfirmableClick =
  | { confirmation?: undefined; onClick?: MouseEventHandler<HTMLButtonElement> }
  | { confirmation: ReactElement; onClick?: () => void };

export const useConfirmedClick = ({ confirmation, onClick }: ConfirmableClick) => {
  const { confirm } = useConfirmation();
  if (!confirmation) return onClick;

  return async (event: MouseEvent<HTMLButtonElement>) => {
    event.preventDefault();
    event.stopPropagation();
    const button = event.currentTarget;
    const form = button.type === 'submit' ? button.form : null;
    if (form && !form.reportValidity()) return;
    if (!(await confirm(confirmation))) return;
    onClick?.();
    form?.requestSubmit(button);
  };
};
