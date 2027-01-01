/**
 * @atlas
 * @kind component, componentPrimitive
 * @partOf primitive:ui
 * @uses none
 */
import { type UseRuleBuilderOptions, useRuleBuilder } from '@inixiative/rules-builder';
import { RuleNode } from '@template/ui/components/rules/condition/RuleNode';
import { cn } from '@template/ui/lib/utils';

export type RuleBuilderProps = UseRuleBuilderOptions & {
  disabled?: boolean;
  className?: string;
};

export const RuleBuilder = ({ disabled = false, className, ...options }: RuleBuilderProps) => {
  const { root } = useRuleBuilder(options);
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
