/**
 * @atlas
 * @kind utils
 * @partOf primitive:ui
 * @uses none
 */
import type {
  ArrayNode,
  Decoration,
  PickOption,
  RuleBuilderSource,
  SourceValues,
} from '@inixiative/rules-builder';
import { clauseAdmitsAxisValue } from '@template/ui/lib/rules/clauseAdmitsAxisValue';
import { dedicatedSourceValues } from '@template/ui/lib/rules/dedicatedSourceValues';
import type { LeafCondition } from '@template/ui/lib/rules/LeafCondition';
import { lockedConditions } from '@template/ui/lib/rules/lockedConditions';
import type { SelectorSpec } from '@template/ui/lib/rules/SelectorSpec';
import { selectorOptionsOfSourceValues } from '@template/ui/lib/rules/selectorOptionsOfSourceValues';
import { sourceValuesGroupAxes } from '@template/ui/lib/rules/sourceValuesGroupAxes';

const admitsLockedConditions = (
  groups: readonly string[] | undefined,
  axes: readonly string[] | undefined,
  locked: readonly LeafCondition[],
  hop = '',
): boolean =>
  locked.every((clause) => {
    const field = String(clause.field);
    const relative = hop && field.startsWith(`${hop}.`) ? field.slice(hop.length + 1) : field;
    const clauseAxis = axes?.indexOf(relative) ?? -1;
    return clauseAxis < 0 || clauseAdmitsAxisValue(groups?.[clauseAxis], clause);
  });

const isUnderRelation = (entry: SourceValues, relation: string | undefined): boolean =>
  !relation || !entry.path || String(entry.path).split('.').includes(relation);

export const selectorItems = (
  sourceValues: SourceValues[] | undefined,
  source: RuleBuilderSource | undefined,
  node: ArrayNode,
  selector: SelectorSpec,
  decoration: Decoration | undefined,
): PickOption[] => {
  const relation = node.field.value;
  const locked = lockedConditions(node, decoration);

  const dedicated = dedicatedSourceValues(sourceValues, relation, selector.field);
  if (dedicated) {
    const axes = sourceValuesGroupAxes(source, dedicated);
    const hop = selector.field.split('.').slice(0, -1).join('.');
    return selectorOptionsOfSourceValues(dedicated.options).filter((option) =>
      admitsLockedConditions(option.groups, axes, locked, hop),
    );
  }

  let hasAxis = false;
  for (const entry of sourceValues ?? []) {
    const axes = sourceValuesGroupAxes(source, entry);
    const axis = axes?.indexOf(selector.field) ?? -1;
    if (axis < 0 || !isUnderRelation(entry, relation)) continue;
    hasAxis = true;
    const admitted = new Set<string>();
    for (const option of entry.options ?? []) {
      const groups = option.groups;
      const axisValue = groups?.[axis];
      if (axisValue !== undefined && admitsLockedConditions(groups, axes, locked))
        admitted.add(axisValue);
    }
    if (admitted.size)
      return [...admitted]
        .sort((a, b) => a.localeCompare(b))
        .map((value) => ({ value, label: value }));
  }
  if (hasAxis) return [];

  const tail = selector.field.split('.').pop();
  for (const entry of sourceValues ?? []) {
    if (entry.field !== tail || !isUnderRelation(entry, relation)) continue;
    const options = selectorOptionsOfSourceValues(entry.options);
    if (options.length) return options;
  }
  return [];
};
