/**
 * @atlas
 * @kind service
 * @partOf feature:segment
 * @uses infrastructure:prisma
 */
import type { SourceValues } from '@inixiative/json-rules';
import { builderSource, type Decoration, type LensBuilderSource } from '@inixiative/rules-builder';
import { fetchSourceValues } from '@template/db';
import type { ProviderModel } from '@template/db/generated/client/enums';
import { resolvedCustomerRelationshipLens } from '#/modules/customerRelationship/lib/resolvedCustomerRelationshipLens';
import { segmentRuleDecoration } from '#/modules/segment/lib/segmentRuleDecoration';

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
  const lens = resolvedCustomerRelationshipLens(ownerModel, ownerId);
  return {
    source: builderSource(lens),
    sourceValues: await fetchSourceValues(lens),
    decoration: segmentRuleDecoration,
  };
};
