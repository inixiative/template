/**
 * @atlas
 * @kind component
 * @partOf primitive:ui
 * @uses none
 */
import { Icon } from '@iconify/react';
import { type ArrayNode, type BuilderNode, facetId } from '@inixiative/rules-builder';
import { Button } from '@template/ui/components/primitives/Button';
import { Select } from '@template/ui/components/primitives/Select';
import { RuleBuilderScopeContext } from '@template/ui/components/rules/RuleBuilderScopeContext';
import { RuleCollapsedRow } from '@template/ui/components/rules/RuleCollapsedRow';
import { RuleFacetFieldPicker } from '@template/ui/components/rules/RuleFacetFieldPicker';
import { RuleMatchToggle } from '@template/ui/components/rules/RuleMatchToggle';
import { RuleNode } from '@template/ui/components/rules/RuleNode';
import { RuleOperatorValue } from '@template/ui/components/rules/RuleOperatorValue';
import { RuleRemoveButton } from '@template/ui/components/rules/RuleRemoveButton';
import { RuleSelectorControl } from '@template/ui/components/rules/RuleSelectorControl';
import { useRelationElementScope } from '@template/ui/hooks/rules/useRelationElementScope';
import { conditionSummary } from '@template/ui/lib/rules/conditionSummary';
import { isLeafComplete } from '@template/ui/lib/rules/isLeafComplete';
import { isSelectorVisible } from '@template/ui/lib/rules/isSelectorVisible';
import { lockedConditionSummary } from '@template/ui/lib/rules/lockedConditionSummary';
import { lockedConditions } from '@template/ui/lib/rules/lockedConditions';
import { relabelOperators } from '@template/ui/lib/rules/relabelOperators';
import { ruleRowClassName } from '@template/ui/lib/rules/ruleRowClassName';
import { selectorClause } from '@template/ui/lib/rules/selectorClause';
import { selectorMultiCount } from '@template/ui/lib/rules/selectorMultiCount';
import { cn } from '@template/ui/lib/utils';
import { startTransition, useContext, useMemo, useState } from 'react';

type QuantifierLabels = { any?: string; none?: string };

export type RuleFacetRowProps = {
  node: ArrayNode;
};

export const RuleFacetRow = ({ node }: RuleFacetRowProps) => {
  const scope = useContext(RuleBuilderScopeContext);
  const { sentence, operatorLabels, collapsible, sourceValues, source, decoration } = scope;
  const elementScope = useRelationElementScope(node);
  const selectors = node.selectors ?? [];
  const arrayOperator = node.arrayOperator;

  const quantifierOptions = useMemo(() => {
    const facet = (decoration?.facets ?? []).find((entry) => facetId(entry) === node.hoist?.id);
    const labels = (facet as { quantifierLabels?: QuantifierLabels } | undefined)?.quantifierLabels;
    if (!labels?.any || !labels.none) return null;
    return [
      { value: 'any', label: labels.any },
      { value: 'none', label: labels.none },
    ];
  }, [decoration, node.hoist?.id]);
  const hasVisibleSelector = useMemo(
    () =>
      selectors.some((selector) =>
        isSelectorVisible(node, selector, sourceValues, source, decoration),
      ),
    [node, selectors, sourceValues, source, decoration],
  );

  const quantifier = arrayOperator?.value ?? 'any';
  const predicate = node.condition;
  const children = predicate?.children ?? [];
  const locked = lockedConditions(node, decoration);
  const selectorFields = new Set(selectors.map((selector) => selector.field));
  const selectorClauses = new Set<BuilderNode>(
    selectors.flatMap((selector) => selectorClause(node, selector) ?? []),
  );
  const editable = children.filter((child) => !selectorClauses.has(child));
  const [first] = editable;
  const rowLeaf =
    editable.length === 1 &&
    first?.kind === 'leaf' &&
    !(first.field?.value && selectorFields.has(first.field.value))
      ? first
      : undefined;

  const [primarySelector] = selectors;
  const primaryMultiCount = primarySelector ? selectorMultiCount(node, primarySelector) : undefined;
  const primarySelectorValue = primarySelector
    ? primaryMultiCount
      ? `${primaryMultiCount} selected`
      : selectorClause(node, primarySelector)?.value?.current
    : undefined;
  const facetLabel = node.hoist?.label ?? node.field.value ?? '';
  const conditionCount = `${editable.length} condition${editable.length === 1 ? '' : 's'}`;
  const summary = () => {
    if (rowLeaf)
      return (
        conditionSummary(
          rowLeaf,
          elementScope,
          primarySelectorValue != null ? String(primarySelectorValue) : undefined,
        ) ?? facetLabel
      );
    if (primarySelectorValue != null)
      return `${facetLabel} is ${primarySelectorValue}${editable.length ? ` (${conditionCount})` : ''}`;
    return editable.length ? `${facetLabel} (${conditionCount})` : facetLabel;
  };

  const areSelectorsComplete = selectors.every((selector) => {
    if (selectorMultiCount(node, selector)) return true;
    const current = selectorClause(node, selector)?.value?.current;
    return current != null && current !== '';
  });
  const isComplete = areSelectorsComplete && (!rowLeaf || isLeafComplete(rowLeaf));
  const [isExpanded, setIsExpanded] = useState(() => (collapsible ? !isComplete : false));
  const lineAddTarget = !rowLeaf && !editable.length ? predicate : undefined;

  if (collapsible && !isExpanded)
    return (
      <RuleCollapsedRow
        slot="rule-facet"
        className={ruleRowClassName(sentence)}
        summary={summary()}
        onExpand={() => setIsExpanded(true)}
        onRemove={node.remove}
      />
    );

  const renderLineEnd = () => {
    if (rowLeaf)
      return (
        <RuleBuilderScopeContext.Provider value={elementScope}>
          {!hasVisibleSelector && rowLeaf.field ? (
            <RuleFacetFieldPicker
              selected={rowLeaf.field.value}
              options={rowLeaf.field.options}
              set={rowLeaf.field.set}
            />
          ) : null}
          <RuleOperatorValue node={rowLeaf} />
        </RuleBuilderScopeContext.Provider>
      );
    if (lineAddTarget)
      return (
        <Button type="button" variant="ghost" size="sm" onClick={lineAddTarget.addRule}>
          + Condition
        </Button>
      );
    return (
      <button
        type="button"
        aria-expanded={isExpanded}
        onClick={() => setIsExpanded((open) => !open)}
        className="cursor-pointer text-xs text-muted-foreground underline-offset-2 transition-colors hover:text-foreground hover:underline"
      >
        {conditionCount}
      </button>
    );
  };

  const renderArrayOperator = () => {
    if (!arrayOperator) return null;
    if (arrayOperator.options.length && (!collapsible || !arrayOperator.hidden))
      return (
        <Select
          aria-label="Match"
          options={relabelOperators(arrayOperator.options, operatorLabels)}
          value={arrayOperator.value ?? ''}
          onChange={(next) => startTransition(() => arrayOperator.set(next))}
          placeholder="match"
          className="h-8 w-24"
        />
      );
    return (
      <span className="font-medium">
        {(arrayOperator.value && operatorLabels?.[arrayOperator.value]) ?? arrayOperator.value}
      </span>
    );
  };

  return (
    <div
      data-slot="rule-facet"
      className={cn(
        'flex flex-col gap-2',
        (!sentence || isExpanded) &&
          'rounded-md border border-border bg-card px-2.5 py-2 shadow-sm',
      )}
    >
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          aria-label={isExpanded ? 'Collapse' : 'Expand'}
          aria-expanded={isExpanded}
          onClick={() => setIsExpanded((open) => !open)}
          className="text-muted-foreground transition-colors hover:text-foreground"
        >
          <Icon
            icon="lucide:chevron-right"
            className={cn('size-4 transition-transform', isExpanded && 'rotate-90')}
          />
        </button>
        <RuleFacetFieldPicker
          selected={node.hoist?.id}
          options={node.field.options}
          set={node.field.set}
        />
        {quantifierOptions && arrayOperator && (quantifier === 'any' || quantifier === 'none') ? (
          <Select
            aria-label="Include or exclude"
            options={quantifierOptions}
            value={quantifier}
            onChange={(next) => startTransition(() => arrayOperator.set(next))}
            className="h-9 w-fit min-w-36"
          />
        ) : null}
        {selectors.map((selector) => (
          <RuleSelectorControl
            key={selector.field}
            node={node}
            selector={selector}
            onPick={() => setIsExpanded(true)}
          />
        ))}
        {renderLineEnd()}
        <RuleRemoveButton onClick={node.remove} />
      </div>
      {isExpanded ? (
        <div className="flex flex-col gap-2 border-t border-border pt-2 pl-6">
          <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
            {renderArrayOperator()}
            <span>of</span>
            <span>{facetLabel}</span>
            {!collapsible && locked.length ? (
              <>
                <span>where</span>
                {locked.map((clause) => (
                  <span key={String(clause.field)} className="rounded bg-muted px-1.5 py-0.5">
                    {lockedConditionSummary(clause, elementScope, node.field.value)}
                  </span>
                ))}
              </>
            ) : null}
          </div>
          {predicate ? (
            <RuleBuilderScopeContext.Provider value={elementScope}>
              {!rowLeaf && editable.length > 1 ? (
                <RuleMatchToggle operator={predicate.operator} />
              ) : null}
              {rowLeaf ? null : editable.map((child) => <RuleNode key={child.id} node={child} />)}
              {lineAddTarget ? null : (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="self-start"
                  onClick={predicate.addRule}
                >
                  + Condition
                </Button>
              )}
            </RuleBuilderScopeContext.Provider>
          ) : null}
        </div>
      ) : null}
    </div>
  );
};
