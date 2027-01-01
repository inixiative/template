/**
 * @atlas
 * @kind component, componentPrimitive
 * @partOf primitive:ui
 * @uses none
 */
import { Icon } from '@iconify/react';

export type RemoveButtonProps = {
  label: string;
  onClick: () => void;
};

export const RemoveButton = ({ label, onClick }: RemoveButtonProps) => (
  <button
    type="button"
    aria-label={label}
    onClick={onClick}
    className="ml-auto text-muted-foreground transition-colors hover:text-destructive"
  >
    <Icon icon="lucide:x" className="size-4" />
  </button>
);
