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

type MembershipBatch = { toAdd: string[]; toRemove: string[] };

const membershipDiff = (
  matchingSet: Set<string>,
  ruleDecidedIds: Set<string>,
): MembershipBatch => ({
  toAdd: [...matchingSet].filter((id) => !ruleDecidedIds.has(id)).sort(),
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
  { toAdd, toRemove }: MembershipBatch,
): Promise<MembershipDiff> =>
  db.txn(async () => {
    const created = await db.segmentMember.createManyAndReturn({
      data: toAdd.map((customerRelationshipId) => ({ segmentId, customerRelationshipId })),
      skipDuplicates: true,
    });
    // why: every writer of these rows inserts, then locks, then updates, so no two deadlock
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

const fetchScopedRuleDecidedMemberIds = async ({
  segmentId,
  within,
  signal,
}: Pick<DiffScope, 'segmentId' | 'within' | 'signal'>): Promise<Set<string>> => {
  if (!within) return fetchRuleDecidedMemberIds(segmentId, signal);
  const rows = await db.segmentMember.findMany({
    where: { ...ruleDecidedMembersWhere(segmentId), customerRelationshipId: { in: within } },
    select: { customerRelationshipId: true },
  });
  return new Set(rows.map((member) => member.customerRelationshipId));
};

const planMembershipWrites = async (
  segmentId: string,
  matchingSet: Set<string>,
  within?: string[],
  signal?: AbortSignal,
): Promise<Array<() => Promise<MembershipDiff>>> => {
  const ruleDecidedIds = await fetchScopedRuleDecidedMemberIds({ segmentId, within, signal });
  if (signal?.aborted) return [];
  const { toAdd, toRemove } = membershipDiff(matchingSet, ruleDecidedIds);
  if (!within) warnIfMassEviction(segmentId, ruleDecidedIds.size, toRemove.length);
  if (!toAdd.length && !toRemove.length) return [];
  const batches: MembershipBatch[] = within
    ? [{ toAdd, toRemove }]
    : [
        ...chunk(toAdd, CHUNK_SIZE).map((batch) => ({ toAdd: batch, toRemove: [] })),
        ...chunk(toRemove, CHUNK_SIZE).map((batch) => ({ toAdd: [], toRemove: batch })),
      ];
  return batches.map((batch) => async () => {
    if (signal?.aborted) return { added: [], removed: [] };
    return writeMemberships(segmentId, batch);
  });
};

const applySerial = async (
  segmentId: string,
  matchingSet: Set<string>,
  within?: string[],
  signal?: AbortSignal,
): Promise<MembershipDiff> => {
  const writes = await planMembershipWrites(segmentId, matchingSet, within, signal);
  const completed: MembershipDiff[] = [];
  for (const write of writes) completed.push(await write());
  return mergeDiffs(completed);
};

const applyParallel = async (
  segmentId: string,
  matchingSet: Set<string>,
  signal?: AbortSignal,
): Promise<MembershipDiff> => {
  const writes = await planMembershipWrites(segmentId, matchingSet, undefined, signal);
  if (!writes.length) return { added: [], removed: [] };

  const settled = await db.parallel(writes, {
    concurrency: minimumConcurrencyLimitFor([ConcurrencyType.db]),
    resolution: 'allSettled',
  });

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

  if (within) return db.txn(() => applySerial(segmentId, matchingSet, within, signal));
  // why: db.parallel throws inside an open transaction
  if (db.isInTxn()) return applySerial(segmentId, matchingSet, undefined, signal);

  return applyParallel(segmentId, matchingSet, signal);
};
