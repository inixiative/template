/**
 * @atlas
 * @kind component
 * @partOf primitive:ui
 * @uses none
 */
import { type UseRuleBuilderOptions, useRuleBuilder } from '@inixiative/rules-builder';
import { RuleNode } from '@template/ui/components/rules/RuleNode';
import { withReadableLabels } from '@template/ui/components/rules/withReadableLabels';
import { cn } from '@template/ui/lib/utils';
import { useMemo } from 'react';

export type RuleBuilderProps = UseRuleBuilderOptions & {
  disabled?: boolean;
  className?: string;
};

export const RuleBuilder = ({ disabled = false, className, ...options }: RuleBuilderProps) => {
  const { source, decoration } = options;
  const labelled = useMemo(() => withReadableLabels(source, decoration), [source, decoration]);
  const { root } = useRuleBuilder({ ...options, decoration: labelled });
  return (
    <div
      data-slot="rule-builder"
      inert={disabled}
      aria-disabled={disabled || undefined}
      className={cn(disabled && 'opacity-60', className)}
    >
      <RuleNode node={root} />
    </div>
  );
};
