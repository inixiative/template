/**
 * @atlas
 * @kind type
 * @partOf primitive:ui
 * @uses none
 */
import type { RuleBuilderValue } from '@template/ui/lib/rules/RuleBuilderValue';

export type RuleBuilderTree = {
  value?: RuleBuilderValue;
  setCondition?: (next: RuleBuilderValue) => void;
};
