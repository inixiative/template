/**
 * @atlas
 * @kind utils
 * @partOf primitive:ui
 * @uses none
 */
import { elementFieldOwner } from '@template/ui/lib/rules/elementFieldOwner';
import { fieldGroupAxes } from '@template/ui/lib/rules/fieldGroupAxes';
import { hiddenGroupAxes } from '@template/ui/lib/rules/hiddenGroupAxes';
import { NO_HIDDEN_AXES } from '@template/ui/lib/rules/noHiddenAxes';
import type { RuleBuilderScope } from '@template/ui/lib/rules/RuleBuilderScope';

export const leafHiddenGroupAxes = (
  scope: Pick<RuleBuilderScope, 'source' | 'decoration' | 'elementModel'>,
  fieldPath: string | undefined,
): ReadonlySet<number> => {
  const { source } = scope;
  if (!fieldPath || !source) return NO_HIDDEN_AXES;
  const owner = elementFieldOwner(source, scope.elementModel ?? source.model, fieldPath);
  if (!owner) return NO_HIDDEN_AXES;
  return hiddenGroupAxes(
    scope,
    owner.model,
    fieldGroupAxes(source, source.mapName, owner.model, owner.field),
  );
};
