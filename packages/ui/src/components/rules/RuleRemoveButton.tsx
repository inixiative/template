/**
 * @atlas
 * @kind component
 * @partOf primitive:ui
 * @uses none
 */
import { Icon } from '@iconify/react';

export type RuleRemoveButtonProps = {
  onClick: () => void;
};

export const RuleRemoveButton = ({ onClick }: RuleRemoveButtonProps) => (
  <button
    type="button"
    aria-label="Remove"
    onClick={onClick}
    className="ml-auto text-muted-foreground transition-colors hover:text-destructive"
  >
    <Icon icon="lucide:x" className="size-4" />
  </button>
);
