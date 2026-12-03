/**
 * @atlas
 * @kind utils
 * @partOf primitive:ui
 * @uses none
 */
import type { RuleBuilderSource, SourceValues } from '@inixiative/rules-builder';
import { fieldGroupAxes } from '@template/ui/lib/rules/fieldGroupAxes';

export const sourceValuesGroupAxes = (
  source: RuleBuilderSource | undefined,
  sourceValues: SourceValues,
): readonly string[] | undefined =>
  (sourceValues as { groupBy?: readonly string[] }).groupBy ??
  fieldGroupAxes(source, sourceValues.mapName, sourceValues.model, sourceValues.field);
