/**
 * @atlas
 * @kind service
 * @partOf feature:segment
 * @uses infrastructure:prisma, primitive:errors
 */
import { db, type Prisma, revive } from '@template/db';
import type { Segment, SegmentMember } from '@template/db/generated/client/client';
import { ManualSegmentMembership } from '@template/db/generated/client/enums';
import { sortBy } from 'es-toolkit';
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

export const updateManualSegmentMemberships = async (
  segment: Segment,
  items: ManualSegmentMembershipItem[],
): Promise<{ segmentMembers: SegmentMember[]; diff: MembershipDiff }> => {
  validateEachCustomerNamedOnce(items);

  const segmentId = segment.id;
  const now = new Date();
  const membersToSetWhere = (manualMembership: ManualSegmentMembership | null) => ({
    segmentId,
    customerRelationshipId: {
      in: customerRelationshipIdsOf(
        items.filter((item) => item.manualMembership === manualMembership),
      ),
    },
  });
  const setManualMembership = (
    where: Prisma.SegmentMemberWhereInput,
    manualMembership: ManualSegmentMembership | null,
  ) =>
    db.withDeleted(() =>
      db.segmentMember.updateManyAndReturn({ where, data: { manualMembership } }),
    );
  const membersToIncludeWhere = membersToSetWhere(ManualSegmentMembership.included);
  const membersToExcludeWhere = membersToSetWhere(ManualSegmentMembership.excluded);

  return db.txn(async () => {
    // why: every row must exist before it is set, or a reconcile running now could add one not set
    await db.segmentMember.createManyAndReturn({
      data: sortBy(items, ['customerRelationshipId'])
        .filter((item) => item.manualMembership !== null)
        .map((item) => ({ ...item, segmentId, deletedAt: now })),
      skipDuplicates: true,
    });
    await db.findForUpdate('SegmentMember', {
      segmentId,
      customerRelationshipId: { in: customerRelationshipIdsOf(items) },
    });
    await setManualMembership(membersToIncludeWhere, ManualSegmentMembership.included);
    await setManualMembership(membersToExcludeWhere, ManualSegmentMembership.excluded);
    const handedBack = await setManualMembership(
      { ...membersToSetWhere(null), manualMembership: { not: null } },
      null,
    );

    const revived = await revive(db.segmentMember, membersToIncludeWhere);
    const tombstoned = await db.segmentMember.updateManyAndReturn({
      where: membersToExcludeWhere,
      data: { deletedAt: now },
    });
    const ruleDiff = await reconcileSegment(segment, {
      within: customerRelationshipIdsOf(handedBack),
    });

    const segmentMembers = await db.withDeleted(() =>
      db.segmentMember.findMany({
        where: { segmentId, customerRelationshipId: { in: customerRelationshipIdsOf(items) } },
      }),
    );
    return {
      segmentMembers,
      diff: {
        added: [...customerRelationshipIdsOf(revived), ...ruleDiff.added],
        removed: [...customerRelationshipIdsOf(tombstoned), ...ruleDiff.removed],
      },
    };
  });
};
