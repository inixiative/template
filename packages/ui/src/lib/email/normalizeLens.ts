/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses none
 */
import type { SourceValues } from '@inixiative/json-rules';
import type { Decoration, RuleBuilderSource } from '@inixiative/rules-builder';

export type NormalizedLensData = {
  source: RuleBuilderSource;
  sourceValues: SourceValues[];
  decoration: Decoration;
};

export const normalizeLens = (raw: {
  source: unknown;
  sourceValues: unknown;
  decoration: unknown;
}): NormalizedLensData => ({
  source: raw.source as RuleBuilderSource,
  sourceValues: raw.sourceValues as SourceValues[],
  decoration: raw.decoration as Decoration,
});
