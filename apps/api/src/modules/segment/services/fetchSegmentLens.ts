/**
 * @atlas
 * @kind service
 * @partOf feature:segment
 * @uses infrastructure:prisma
 */
import { type SourceValues, toSourceQueries } from '@inixiative/json-rules';
import { builderSource, type Decoration, type LensBuilderSource } from '@inixiative/rules-builder';
import { sourceQueryValues } from '@template/db';
import type { ProviderModel } from '@template/db/generated/client/enums';
import { resolvedCustomerRelationshipLens } from '#/modules/customerRelationship/lib/resolvedCustomerRelationshipLens';
import { segmentRuleDecoration } from '#/modules/segment/lib/segmentRuleDecoration';

export type SegmentLens = {
  source: LensBuilderSource;
  sourceValues: SourceValues[];
  decoration: Decoration;
};

/** What an owner's segment editor is drawn from; its options are the tags and segments that owner may name. */
export const fetchSegmentLens = async (
  ownerModel: ProviderModel,
  ownerId: string,
): Promise<SegmentLens> => {
  const lens = resolvedCustomerRelationshipLens(ownerModel, ownerId);
  return {
    source: builderSource(lens),
    sourceValues: await Promise.all(
      toSourceQueries(lens).map((query) => sourceQueryValues(query, { lens })),
    ),
    decoration: segmentRuleDecoration,
  };
};
