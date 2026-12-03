/**
 * @atlas
 * @kind utils
 * @partOf primitive:ui
 * @uses none
 */

import type { RuleBuilderScope } from '@template/ui/lib/rules/RuleBuilderScope';
import { relationModelName } from '@template/ui/lib/rules/relationModelName';

export const decoratedRelationLabel = (
  scope: RuleBuilderScope,
  relation: string,
): string | undefined => {
  const model = relationModelName(scope.source, relation);
  if (!model) return undefined;
  return scope.decoration?.labels?.models?.[model]?.label;
};
