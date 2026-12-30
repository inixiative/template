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
  source: Record<string, unknown>;
  sourceValues: SourceValues[];
  decoration: Record<string, unknown>;
}): NormalizedLensData => ({
  source: raw.source as unknown as RuleBuilderSource,
  sourceValues: raw.sourceValues,
  decoration: raw.decoration as unknown as Decoration,
});
