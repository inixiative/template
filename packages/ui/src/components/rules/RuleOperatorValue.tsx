/**
 * @atlas
 * @kind component
 * @partOf primitive:ui
 * @uses none
 */
import type { LeafNode } from '@inixiative/rules-builder';
import { Select } from '@template/ui/components/primitives/Select';
import { RuleBuilderScopeContext } from '@template/ui/components/rules/RuleBuilderScopeContext';
import { RuleBuilderTreeContext } from '@template/ui/components/rules/RuleBuilderTreeContext';
import { RuleRangeValue } from '@template/ui/components/rules/RuleRangeValue';
import { RuleRelativeDateSelect } from '@template/ui/components/rules/RuleRelativeDateSelect';
import { RuleValueInput } from '@template/ui/components/rules/RuleValueInput';
import { comparedFieldLabel } from '@template/ui/lib/rules/comparedFieldLabel';
import { comparedFieldPaths } from '@template/ui/lib/rules/comparedFieldPaths';
import { isRangeShape } from '@template/ui/lib/rules/isRangeShape';
import { leafHiddenGroupAxes } from '@template/ui/lib/rules/leafHiddenGroupAxes';
import { operatorsForFieldKind } from '@template/ui/lib/rules/operatorsForFieldKind';
import { optionsInAlphabeticalOrder } from '@template/ui/lib/rules/optionsInAlphabeticalOrder';
import { relabelOperators } from '@template/ui/lib/rules/relabelOperators';
import { sectionedOptions } from '@template/ui/lib/rules/sectionedOptions';
import { cn } from '@template/ui/lib/utils';
import { startTransition, useContext, useMemo } from 'react';

const hasLiteralValue = (current: unknown): boolean =>
  Array.isArray(current) ? current.length > 0 : current != null && current !== '';

export type RuleOperatorValueProps = {
  node: LeafNode;
};

export const RuleOperatorValue = ({ node }: RuleOperatorValueProps) => {
  const { operatorLabels, decoration, source, elementModel } = useContext(RuleBuilderScopeContext);
  const { value: tree } = useContext(RuleBuilderTreeContext);
  const value = node.value;
  const operator = node.operator;
  const fieldPath = node.field?.value;
  // why: a leaf holding its own literal is never a field-to-field comparison, even when one shares its field and operator
  const comparedLabel = useMemo(
    () =>
      hasLiteralValue(value?.current)
        ? null
        : comparedFieldLabel(comparedFieldPaths(tree, fieldPath, operator?.value), decoration),
    [tree, fieldPath, operator?.value, value?.current, decoration],
  );
  const options = value?.options?.length ? value.options : undefined;
  const hidden = useMemo(
    () => leafHiddenGroupAxes({ source, decoration, elementModel }, fieldPath),
    [source, decoration, elementModel, fieldPath],
  );
  const multipleOptions = useMemo(
    () => (options && value?.shape !== 'dayList' ? optionsInAlphabeticalOrder(options) : options),
    [options, value?.shape],
  );
  const singleOptions = useMemo(
    () => (options ? sectionedOptions(options, hidden) : undefined),
    [options, hidden],
  );
  if (!operator || !value) return null;

  const renderValue = () => {
    if (comparedLabel)
      return (
        <span
          data-slot="rule-compared-field"
          className="inline-flex items-center gap-1 rounded-md border border-dashed px-2 py-1 text-sm text-muted-foreground"
        >
          <span className="text-xs uppercase tracking-wide">compared to</span>
          <span className="text-foreground">{comparedLabel}</span>
        </span>
      );
    if (value.shape === 'none') return null;
    if (value.shape === 'dateWindow') return <RuleRelativeDateSelect node={node} />;
    if (isRangeShape(value.shape)) return <RuleRangeValue value={value} />;
    const isArray = value.shape === 'array' || value.shape === 'dayList';
    const isInvalid = value.valid === false && hasLiteralValue(value.current);
    return (
      <RuleValueInput
        kind={value.kind}
        shape={value.shape}
        options={isArray ? multipleOptions : singleOptions}
        value={value.current}
        onChange={(next) =>
          options || value.kind === 'Boolean' || value.kind === 'DateTime'
            ? startTransition(() => value.set(next))
            : value.set(next)
        }
        className={cn(
          isArray ? 'min-w-44' : 'w-44',
          isInvalid && 'border-destructive text-destructive',
        )}
      />
    );
  };

  return (
    <>
      <Select
        aria-label="Operator"
        options={relabelOperators(
          operatorsForFieldKind(operator.options, value.kind, operator.value),
          operatorLabels,
        )}
        value={operator.value ?? ''}
        onChange={(next) => startTransition(() => operator.set(next))}
        placeholder="operator"
        className="h-9 w-44"
      />
      {renderValue()}
    </>
  );
};
