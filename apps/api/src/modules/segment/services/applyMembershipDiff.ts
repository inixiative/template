/**
 * @atlas
 * @kind service
 * @partOf feature:segment
 * @uses infrastructure:prisma, primitive:shared
 */
import { db, revive } from '@template/db';
import { log } from '@template/shared/logger';
import {
  ConcurrencyType,
  minimumConcurrencyLimitFor,
  throwIfFailures,
} from '@template/shared/utils';
import { chunk } from 'es-toolkit';

export type MembershipDiff = { added: string[]; removed: string[] };

export class PartialMembershipDiffError extends Error {
  constructor(
    readonly committed: MembershipDiff,
    override readonly cause: unknown,
  ) {
    super(
      `Segment membership reconcile partially failed after committing ${committed.added.length} additions and ${committed.removed.length} removals`,
      { cause },
    );
    this.name = 'PartialMembershipDiffError';
  }
}

const MASS_EVICTION_RATIO = 0.25;
const MASS_EVICTION_MIN_MEMBERS = 50;
const CHUNK_SIZE = 2_000;

type DiffScope = {
  segmentId: string;
  matching: Iterable<string>;
  within?: string[];
  signal?: AbortSignal;
};

// why: reconcile neither counts nor writes a member set by hand
const ruleDecidedMembersWhere = (segmentId: string) => ({ segmentId, manualMembership: null });

type PlannedMembershipDiff = { toAdd: string[]; toRemove: string[] };

const plannedMembershipDiff = (
  matchingSet: Set<string>,
  ruleDecidedIds: Set<string>,
): PlannedMembershipDiff => ({
  toAdd: [...matchingSet].filter((id) => !ruleDecidedIds.has(id)),
  toRemove: [...ruleDecidedIds].filter((id) => !matchingSet.has(id)),
});

const fetchRuleDecidedMemberIds = async (
  segmentId: string,
  signal?: AbortSignal,
): Promise<Set<string>> => {
  const ids = new Set<string>();
  let cursor: string | undefined;
  for (;;) {
    if (signal?.aborted) return ids;
    const rows = await db.segmentMember.findMany({
      where: {
        ...ruleDecidedMembersWhere(segmentId),
        ...(cursor && { customerRelationshipId: { gt: cursor } }),
      },
      select: { customerRelationshipId: true },
      orderBy: { customerRelationshipId: 'asc' },
      take: CHUNK_SIZE,
    });
    for (const row of rows) ids.add(row.customerRelationshipId);
    if (rows.length < CHUNK_SIZE) break;
    cursor = rows[rows.length - 1]?.customerRelationshipId;
  }
  return ids;
};

const writeMemberships = (
  segmentId: string,
  { toAdd, toRemove }: PlannedMembershipDiff,
): Promise<MembershipDiff> =>
  db.txn(async () => {
    const created = await db.segmentMember.createManyAndReturn({
      data: toAdd
        .toSorted()
        .map((customerRelationshipId) => ({ segmentId, customerRelationshipId })),
      skipDuplicates: true,
    });
    // why: a change by hand takes the same order (insert, lock, update), so the two never deadlock
    await db.findForUpdate('SegmentMember', {
      segmentId,
      customerRelationshipId: { in: [...toAdd, ...toRemove] },
    });
    const revived = await revive(db.segmentMember, {
      ...ruleDecidedMembersWhere(segmentId),
      customerRelationshipId: { in: toAdd },
    });
    const tombstoned = await db.segmentMember.updateManyAndReturn({
      where: { ...ruleDecidedMembersWhere(segmentId), customerRelationshipId: { in: toRemove } },
      data: { deletedAt: new Date() },
    });
    return {
      added: [...revived, ...created].map((member) => member.customerRelationshipId),
      removed: tombstoned.map((member) => member.customerRelationshipId),
    };
  });

const warnIfMassEviction = (
  segmentId: string,
  ruleDecidedCount: number,
  removedCount: number,
): void => {
  if (
    ruleDecidedCount >= MASS_EVICTION_MIN_MEMBERS &&
    removedCount / ruleDecidedCount > MASS_EVICTION_RATIO
  ) {
    log.warn(
      `reconcile evicting ${removedCount} of ${ruleDecidedCount} rule-decided members from segment ${segmentId}`,
    );
  }
};

const mergeDiffs = (diffs: MembershipDiff[]): MembershipDiff => {
  const added: string[] = [];
  const removed: string[] = [];
  for (const diff of diffs) {
    added.push(...diff.added);
    removed.push(...diff.removed);
  }
  return { added, removed };
};

const applyWithin = async (
  segmentId: string,
  matchingSet: Set<string>,
  within: string[],
): Promise<MembershipDiff> => {
  const rows = await db.segmentMember.findMany({
    where: { ...ruleDecidedMembersWhere(segmentId), customerRelationshipId: { in: within } },
    select: { customerRelationshipId: true },
  });
  const planned = plannedMembershipDiff(
    matchingSet,
    new Set(rows.map((member) => member.customerRelationshipId)),
  );
  if (!planned.toAdd.length && !planned.toRemove.length) return { added: [], removed: [] };
  return writeMemberships(segmentId, planned);
};

const applyToWholeSegment = async (
  segmentId: string,
  matchingSet: Set<string>,
  signal?: AbortSignal,
): Promise<MembershipDiff> => {
  const ruleDecidedIds = await fetchRuleDecidedMemberIds(segmentId, signal);
  if (signal?.aborted) return { added: [], removed: [] };
  const { toAdd, toRemove } = plannedMembershipDiff(matchingSet, ruleDecidedIds);
  warnIfMassEviction(segmentId, ruleDecidedIds.size, toRemove.length);
  const plannedChunks: PlannedMembershipDiff[] = [
    ...chunk(toAdd, CHUNK_SIZE).map((ids) => ({ toAdd: ids, toRemove: [] })),
    ...chunk(toRemove, CHUNK_SIZE).map((ids) => ({ toAdd: [], toRemove: ids })),
  ];

  const settled = await db.parallel(
    plannedChunks.map((planned) => async () => {
      if (signal?.aborted) return { added: [], removed: [] };
      return writeMemberships(segmentId, planned);
    }),
    {
      concurrency: minimumConcurrencyLimitFor([ConcurrencyType.db]),
      resolution: 'allSettled',
    },
  );

  const committed = mergeDiffs(
    settled
      .filter(
        (result): result is PromiseFulfilledResult<MembershipDiff> => result.status === 'fulfilled',
      )
      .map((result) => result.value),
  );
  const rejections = settled
    .filter((result): result is PromiseRejectedResult => result.status === 'rejected')
    .map((result) => result.reason);

  try {
    throwIfFailures('segment diff chunk failed', rejections);
  } catch (cause) {
    if (!committed.added.length && !committed.removed.length) throw cause;
    throw new PartialMembershipDiffError(committed, cause);
  }

  return committed;
};

export const applyMembershipDiff = async ({
  segmentId,
  matching,
  within,
  signal,
}: DiffScope): Promise<MembershipDiff> => {
  const matchingSet = new Set(matching);
  if (within) return applyWithin(segmentId, matchingSet, within);
  return applyToWholeSegment(segmentId, matchingSet, signal);
};
