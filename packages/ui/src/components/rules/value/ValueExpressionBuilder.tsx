/**
 * @atlas
 * @kind component, componentPrimitive
 * @partOf primitive:ui
 * @uses none
 */
import {
  type UseValueExpressionBuilderOptions,
  useValueExpressionBuilder,
} from '@inixiative/rules-builder';
import { ValueNode } from '@template/ui/components/rules/value/ValueNode';
import { ValueTypeBadge } from '@template/ui/components/rules/value/ValueTypeBadge';
import { cn } from '@template/ui/lib/utils';

export type ValueExpressionBuilderProps = UseValueExpressionBuilderOptions & {
  disabled?: boolean;
  className?: string;
};

export const ValueExpressionBuilder = ({
  disabled = false,
  className,
  ...options
}: ValueExpressionBuilderProps) => {
  const { root } = useValueExpressionBuilder(options);
  return (
    <div
      data-slot="value-expression-builder"
      inert={disabled}
      aria-disabled={disabled || undefined}
      className={cn('flex flex-col gap-2', disabled && 'opacity-60', className)}
    >
      <ValueNode node={root} />
      {root.type ? (
        <div className="flex items-center gap-2">
          <ValueTypeBadge type={root.type} accepted={root.accepted} />
        </div>
      ) : null}
    </div>
  );
};
