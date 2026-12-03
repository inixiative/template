/**
 * @atlas
 * @kind type
 * @partOf primitive:ui
 * @uses none
 */
import type { Decoration, RuleBuilderSource, SourceValues } from '@inixiative/rules-builder';
import type { FacetGroups } from '@template/ui/lib/rules/FacetGroups';

export type RuleBuilderScope = {
  groups: FacetGroups;
  rootLabel: string;
  rootIcon?: string;
  sentence?: boolean;
  sourceValues?: SourceValues[];
  source?: RuleBuilderSource;
  operatorLabels?: Record<string, string>;
  decoration?: Decoration;
  elementModel?: string;
  collapsible?: boolean;
};
