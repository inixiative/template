/**
 * @atlas
 * @kind utils
 * @partOf primitive:ui
 * @uses none
 */
import { elementFieldOwner } from '@template/ui/lib/rules/elementFieldOwner';
import { fieldDecorOf } from '@template/ui/lib/rules/fieldDecorOf';
import type { RuleBuilderScope } from '@template/ui/lib/rules/RuleBuilderScope';

export const decoratedFieldLabel = (scope: RuleBuilderScope, path: string): string | undefined => {
  const owner = elementFieldOwner(scope.source, scope.elementModel, path);
  if (!owner) return undefined;
  return fieldDecorOf(scope.decoration, owner.model, owner.field)?.label;
};
