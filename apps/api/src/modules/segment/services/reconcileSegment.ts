/**
 * @atlas
 * @kind service
 * @partOf feature:segment
 * @uses infrastructure:prisma, primitive:shared
 */
import { isEqualValue } from '@inixiative/json-rules';
import type { Segment } from '@template/db/generated/client/client';
import { SegmentType } from '@template/db/generated/client/enums';
import { log } from '@template/shared/logger';
import { RuleDegradedError } from '@template/shared/rules';
import {
  applyMembershipDiff,
  type MembershipDiff,
} from '#/modules/segment/services/applyMembershipDiff';
import { evaluateSegment } from '#/modules/segment/services/evaluateSegment';

export const isReconcilable = (segment: Segment): boolean =>
  !segment.deletedAt && !!segment.conditions;

export const isReconcilableDynamicSegment = (segment: Segment): boolean =>
  segment.type === SegmentType.dynamic && isReconcilable(segment);

export const segmentNeedsReconcile = (segment: Segment, previous?: Segment): boolean => {
  if (!isReconcilable(segment)) return false;
  if (!previous) return true;
  return (
    !isEqualValue(previous.conditions, segment.conditions) ||
    (segment.type === SegmentType.dynamic && previous.type !== segment.type)
  );
};

export const reconcileSegment = async (
  segment: Segment,
  { within, signal }: { within?: string[]; signal?: AbortSignal } = {},
): Promise<MembershipDiff> => {
  const unchanged: MembershipDiff = { added: [], removed: [] };
  if (!isReconcilable(segment) || within?.length === 0) return unchanged;
  let matching: string[];
  try {
    matching = await evaluateSegment(segment, within);
  } catch (error) {
    if (!(error instanceof RuleDegradedError)) throw error;
    log.warn(`reconcileSegment: ${error.message}`);
    return unchanged;
  }
  if (signal?.aborted) return unchanged;
  return applyMembershipDiff({ segmentId: segment.id, matching, within, signal });
};
