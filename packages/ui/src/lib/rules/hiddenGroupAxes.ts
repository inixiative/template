/**
 * @atlas
 * @kind utils
 * @partOf primitive:ui
 * @uses none
 */
import { elementFieldOwner } from '@template/ui/lib/rules/elementFieldOwner';
import { fieldDecorOf } from '@template/ui/lib/rules/fieldDecorOf';
import { NO_HIDDEN_AXES } from '@template/ui/lib/rules/noHiddenAxes';
import type { RuleBuilderScope } from '@template/ui/lib/rules/RuleBuilderScope';

export const hiddenGroupAxes = (
  scope: Pick<RuleBuilderScope, 'source' | 'decoration'>,
  model: string | undefined,
  axes: readonly string[] | undefined,
): ReadonlySet<number> => {
  if (!scope.decoration?.labels?.fields || !axes) return NO_HIDDEN_AXES;
  return new Set(
    axes.flatMap((axis, index) => {
      const owner = elementFieldOwner(scope.source, model, axis);
      return owner && fieldDecorOf(scope.decoration, owner.model, owner.field)?.hidden
        ? [index]
        : [];
    }),
  );
};
