/**
 * @atlas
 * @kind component
 * @partOf primitive:ui
 * @uses none
 */
import { Icon } from '@iconify/react';
import { cn } from '@template/ui/lib/utils';

export type RuleRemoveButtonProps = {
  onClick?: () => void;
};

export const RuleRemoveButton = ({ onClick }: RuleRemoveButtonProps) => (
  <button
    type="button"
    aria-label="Remove"
    onClick={onClick}
    disabled={!onClick}
    className={cn(
      'ml-auto text-muted-foreground transition-colors hover:text-destructive',
      !onClick && 'invisible',
    )}
  >
    <Icon icon="lucide:x" className="size-4" />
  </button>
);
