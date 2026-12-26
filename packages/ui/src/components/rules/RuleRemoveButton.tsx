/**
 * @atlas
 * @kind component, componentPrimitive
 * @partOf primitive:ui
 * @uses none
 */
import { Icon } from '@iconify/react';

export type RuleRemoveButtonProps = {
  label: string;
  onClick: () => void;
};

export const RuleRemoveButton = ({ label, onClick }: RuleRemoveButtonProps) => (
  <button
    type="button"
    aria-label={label}
    onClick={onClick}
    className="ml-auto text-muted-foreground transition-colors hover:text-destructive"
  >
    <Icon icon="lucide:x" className="size-4" />
  </button>
);
