/**
 * @atlas
 * @kind service
 * @partOf feature:segment
 * @uses infrastructure:prisma, primitive:errors
 */
import { db, type Prisma, revive } from '@template/db';
import type { Segment, SegmentMember } from '@template/db/generated/client/client';
import { ManualSegmentMembership } from '@template/db/generated/client/enums';
import { log } from '@template/shared/logger';
import { RuleDegradedError } from '@template/shared/rules';
import { makeError } from '#/lib/errors';
import type { ManualSegmentMembershipItem } from '#/modules/segment/schemas/segmentSchemas';
import type { MembershipDiff } from '#/modules/segment/services/applyMembershipDiff';
import { reconcileSegment } from '#/modules/segment/services/reconcileSegment';

const validateEachCustomerNamedOnce = (items: ManualSegmentMembershipItem[]): void => {
  const seen = new Set<string>();
  for (const { customerRelationshipId } of items) {
    if (seen.has(customerRelationshipId))
      throw makeError({
        status: 422,
        message: `Duplicate customer relationship '${customerRelationshipId}' in batch`,
      });
    seen.add(customerRelationshipId);
  }
};

const customerRelationshipIdsOf = (rows: { customerRelationshipId: string }[]): string[] =>
  rows.map((row) => row.customerRelationshipId);

const reconcileCustomersHandedBackToRule = async (
  segment: Segment,
  within: string[],
): Promise<MembershipDiff> => {
  if (!within.length) return { added: [], removed: [] };
  try {
    return await reconcileSegment(segment, { within });
  } catch (error) {
    // why: a degraded rule does nothing new, so they keep the membership they had
    if (!(error instanceof RuleDegradedError)) throw error;
    log.warn(`updateManualSegmentMemberships: ${error.message}`);
    return { added: [], removed: [] };
  }
};

export const updateManualSegmentMemberships = async (
  segment: Segment,
  items: ManualSegmentMembershipItem[],
): Promise<{ segmentMembers: SegmentMember[]; diff: MembershipDiff }> => {
  validateEachCustomerNamedOnce(items);

  const segmentId = segment.id;
  const now = new Date();
  const membersSetTo = (manualMembership: ManualSegmentMembership | null) => ({
    segmentId,
    customerRelationshipId: {
      in: customerRelationshipIdsOf(
        items.filter((item) => item.manualMembership === manualMembership),
      ),
    },
  });
  const mark = (
    where: Prisma.SegmentMemberWhereInput,
    manualMembership: ManualSegmentMembership | null,
  ) =>
    db.withDeleted(() =>
      db.segmentMember.updateManyAndReturn({ where, data: { manualMembership } }),
    );
  const included = membersSetTo(ManualSegmentMembership.included);
  const excluded = membersSetTo(ManualSegmentMembership.excluded);

  return db.txn(async () => {
    // why: every row must exist before it is marked, or a reconcile running now could add one unmarked
    await db.segmentMember.createManyAndReturn({
      data: items
        .filter((item) => item.manualMembership !== null)
        .map((item) => ({ ...item, segmentId, deletedAt: now })),
      skipDuplicates: true,
    });
    await mark(included, ManualSegmentMembership.included);
    await mark(excluded, ManualSegmentMembership.excluded);
    const handedBack = await mark({ ...membersSetTo(null), manualMembership: { not: null } }, null);

    const revived = await revive(db.segmentMember, included);
    const tombstoned = await db.segmentMember.updateManyAndReturn({
      where: excluded,
      data: { deletedAt: now },
    });
    const byRule = await reconcileCustomersHandedBackToRule(
      segment,
      customerRelationshipIdsOf(handedBack),
    );

    const segmentMembers = await db.withDeleted(() =>
      db.segmentMember.findMany({
        where: { segmentId, customerRelationshipId: { in: customerRelationshipIdsOf(items) } },
      }),
    );
    return {
      segmentMembers,
      diff: {
        added: [...customerRelationshipIdsOf(revived), ...byRule.added],
        removed: [...customerRelationshipIdsOf(tombstoned), ...byRule.removed],
      },
    };
  });
};
