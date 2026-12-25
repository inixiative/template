/**
 * @atlas
 * @kind service
 * @partOf feature:segment
 * @uses infrastructure:prisma
 */
import { db } from '@template/db';
import type { Segment } from '@template/db/generated/client/client';
import { SegmentType } from '@template/db/generated/client/enums';
import { mapGroups } from '@template/shared/utils/mapGroups';
import { segmentOwnerId } from '#/modules/segment/lib/segmentOwner';
import { filterSegmentsWithoutRuleIssues } from '#/modules/segment/services/attachRuleHealthToSegments';
import { isReconcilableDynamicSegment } from '#/modules/segment/services/reconcileSegment';
import {
  sortByDependency,
  targetSegmentIdsBySegmentId,
} from '#/modules/segment/services/segmentReferenceGraph';

export const fetchHealthyDynamicSegmentsInDependencyOrder = async (): Promise<Segment[]> => {
  const dynamic = await db.segment.findMany({
    where: { type: SegmentType.dynamic },
  });
  const sound = await filterSegmentsWithoutRuleIssues(dynamic.filter(isReconcilableDynamicSegment));
  return mapGroups(
    sound,
    (segment) => `${segment.ownerModel}:${segmentOwnerId(segment)}`,
    (owned) => sortByDependency(owned, targetSegmentIdsBySegmentId(owned)),
  ).flat();
};
