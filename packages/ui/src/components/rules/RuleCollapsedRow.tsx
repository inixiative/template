/**
 * @atlas
 * @kind component
 * @partOf primitive:ui
 * @uses none
 */
import { Icon } from '@iconify/react';
import { RuleRemoveButton } from '@template/ui/components/rules/RuleRemoveButton';

export type RuleCollapsedRowProps = {
  slot: string;
  className: string;
  summary: string;
  onExpand: () => void;
  onRemove?: () => void;
};

export const RuleCollapsedRow = ({
  slot,
  className,
  summary,
  onExpand,
  onRemove,
}: RuleCollapsedRowProps) => (
  <div data-slot={slot} className={className}>
    <button
      type="button"
      aria-expanded={false}
      onClick={onExpand}
      className="flex cursor-pointer items-center gap-2 text-left text-muted-foreground transition-colors hover:text-foreground"
    >
      <Icon icon="lucide:chevron-right" className="size-4 shrink-0" aria-hidden="true" />
      <span className="text-sm text-foreground">{summary}</span>
    </button>
    <RuleRemoveButton onClick={onRemove} />
  </div>
);
