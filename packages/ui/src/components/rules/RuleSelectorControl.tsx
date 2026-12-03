/**
 * @atlas
 * @kind component
 * @partOf primitive:ui
 * @uses none
 */
import {
  type ArrayNode,
  facetId,
  getNode,
  setNode,
  writeSelectorClause,
} from '@inixiative/rules-builder';
import { SearchableSelect } from '@template/ui/components/primitives/SearchableSelect';
import { RuleBuilderScopeContext } from '@template/ui/components/rules/RuleBuilderScopeContext';
import { RuleBuilderTreeContext } from '@template/ui/components/rules/RuleBuilderTreeContext';
import { isSelectorVisible } from '@template/ui/lib/rules/isSelectorVisible';
import type { RuleBuilderValue } from '@template/ui/lib/rules/RuleBuilderValue';
import type { SelectorSpec } from '@template/ui/lib/rules/SelectorSpec';
import { sectionedOptions } from '@template/ui/lib/rules/sectionedOptions';
import { selectorClause } from '@template/ui/lib/rules/selectorClause';
import { selectorHiddenGroupAxes } from '@template/ui/lib/rules/selectorHiddenGroupAxes';
import { selectorItems } from '@template/ui/lib/rules/selectorItems';
import { selectorMultiCount } from '@template/ui/lib/rules/selectorMultiCount';
import { startTransition, useContext, useMemo } from 'react';

const ANY_VALUE = '~any';
const MULTIPLE_VALUE = '~multiple';
const PICKED_PREFIX = '~value:';

export type RuleSelectorControlProps = {
  node: ArrayNode;
  selector: SelectorSpec;
  onPick?: () => void;
};

export const RuleSelectorControl = ({ node, selector, onPick }: RuleSelectorControlProps) => {
  const { sourceValues, source, decoration } = useContext(RuleBuilderScopeContext);
  const { value: tree, setCondition } = useContext(RuleBuilderTreeContext);
  const clause = selectorClause(node, selector);
  const multiCount = selectorMultiCount(node, selector);
  const items = useMemo(
    () => selectorItems(sourceValues, source, node, selector, decoration),
    [sourceValues, source, node, selector, decoration],
  );
  const hidden = useMemo(
    () => selectorHiddenGroupAxes({ sourceValues, source, decoration }, node, selector),
    [sourceValues, source, decoration, node, selector],
  );
  const options = useMemo(
    () => [
      { value: ANY_VALUE, label: selector.anyLabel ?? 'Any' },
      ...(multiCount ? [{ value: MULTIPLE_VALUE, label: `${multiCount} selected` }] : []),
      ...sectionedOptions(items.length ? items : (clause?.value?.options ?? []), hidden).map(
        (option) => ({
          ...option,
          value: `${PICKED_PREFIX}${String(option.value)}`,
        }),
      ),
    ],
    [items, clause, selector.anyLabel, multiCount, hidden],
  );
  if (!isSelectorVisible(node, selector, sourceValues, source, decoration) && !multiCount)
    return null;

  const writeClause = (next: string | null) => {
    if (node.setSelectorClause) {
      node.setSelectorClause(selector.field, next);
      return;
    }
    if (clause) {
      if (next == null) clause.remove();
      else clause.value?.set(next);
      return;
    }
    const facet = decoration?.facets.find((entry) => facetId(entry) === node.hoist?.id);
    if (next == null || !tree || !setCondition || !facet) return;
    const target = getNode(tree, node.path) as Record<string, unknown> | undefined;
    if (!target || target.field !== node.field.value) return;
    const condition = writeSelectorClause(
      facet,
      target.condition as RuleBuilderValue | undefined,
      selector.field,
      next,
    );
    setCondition(setNode(tree, node.path, { ...target, condition } as RuleBuilderValue));
  };

  const currentValue = clause?.value?.current;
  const selectedValue = multiCount
    ? MULTIPLE_VALUE
    : currentValue == null
      ? ANY_VALUE
      : `${PICKED_PREFIX}${String(currentValue)}`;

  return (
    <SearchableSelect
      aria-label={selector.label ?? 'Field'}
      options={options}
      value={selectedValue}
      onChange={(next) => {
        if (next === MULTIPLE_VALUE) return;
        const picked = next === ANY_VALUE || next === '' ? null : next.slice(PICKED_PREFIX.length);
        startTransition(() => writeClause(picked));
        if (picked != null) onPick?.();
      }}
      placeholder={selector.anyLabel ?? 'Any'}
      className="h-9 w-44"
    />
  );
};
