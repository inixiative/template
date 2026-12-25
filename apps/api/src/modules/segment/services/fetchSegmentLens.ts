/**
 * @atlas
 * @kind service
 * @partOf feature:segment
 * @uses infrastructure:prisma
 */
import { bindLens, type SourceValues } from '@inixiative/json-rules';
import { builderSource, type Decoration, type LensBuilderSource } from '@inixiative/rules-builder';
import { fetchSourceValues, polymorphicBindings } from '@template/db';
import type { ProviderModel } from '@template/db/generated/client/enums';
import { segmentRuleDecoration } from '#/modules/segment/lib/segmentRuleDecoration';
import { segmentRuleLens } from '#/modules/segment/lib/segmentRuleLens';

export type SegmentLensSurface = {
  source: LensBuilderSource;
  sourceValues: SourceValues[];
  decoration: Decoration;
};

/** The authoring lens for an owner's segments, with the tags and segments that owner may name. */
export const fetchSegmentLens = async (
  ownerModel: ProviderModel,
  ownerId: string,
): Promise<SegmentLensSurface> => {
  const lens = bindLens(segmentRuleLens, polymorphicBindings(ownerModel, ownerId));
  return {
    source: builderSource(lens),
    sourceValues: await fetchSourceValues(lens),
    decoration: segmentRuleDecoration,
  };
};
