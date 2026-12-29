/**
 * @atlas
 * @kind utils
 * @partOf mutex
 * @uses infrastructure:redis
 */
import { AsyncLocalStorage } from 'node:async_hooks';
import { db, makeLock } from '@template/db';
import { makeError } from '#/lib/errors';

const heldOwnerLocks = new AsyncLocalStorage<Set<string>>();

// One scope per owner-wide invariant that row locks cannot protect. `rules` is the first: an
// owner's rule graph, where segment A may name segment B and B may name A, and a save of either
// validates against the graph and then writes into it. `entitlements` is a holder's set of
// entitlement rows, which must keep holding something when two removals race. `containers` is the
// owner's artifact placement graph (cross-owner writes acquire each involved owner's lock in sorted order). `email` is the
// owner's template and component authoring graph (shared inline components and slug/kind invariants). A new owner-wide, cross-row
// invariant adds a scope here rather than a second lock helper.
export type OwnerLockScope = 'rules' | 'entitlements' | 'containers' | 'email';

type Owner = { ownerModel: string; ownerId: string };

// The TTL and heartbeat match the other transaction-length locks: a crashed holder frees the key in
// ten seconds, and the heartbeat keeps a slow save alive past that.
const OWNER_LOCK = { ttlMs: 10_000, heartbeatMs: 3_000 };
export const OWNER_LOCK_WAIT_MS = 3_000;

/**
 * Serializes writes that can collide across rows of one owner. Two admins saving segments that
 * name each other at the same moment each hold their own row and then wait for the other's; the
 * cycle check each ran saw a graph without the other's edge. Every save in the scope goes through
 * the lock, so the second waits for the first to commit, then validates against the graph the first
 * wrote. Other owners, and writes outside the scope, never wait.
 *
 * The lock is held until the writes made under it commit. Outside a transaction it is taken before
 * `fn` opens its own and released when `fn` returns, and it is not re-entrant. Inside one (a
 * `transactionAll` batch's sub-request), `fn`'s writes commit with that transaction, so the lock
 * goes through `db.withLockUntilSettled` and drops when the transaction settles
 * (docs/claude/DATABASE.md).
 *
 * Waiting longer than `waitMs` ends in a 409 with a retry message rather than a hung request; these
 * writes are admin-paced, so a wait that long means something other than a neighbouring save.
 */
export const withOwnerLock = async <T>(
  { ownerModel, ownerId }: Owner,
  scope: OwnerLockScope,
  fn: () => Promise<T>,
  waitMs: number = OWNER_LOCK_WAIT_MS,
): Promise<T> => {
  const heldKey = `${scope}:${ownerModel}:${ownerId}`;
  const currentHeld = heldOwnerLocks.getStore();
  if (currentHeld?.has(heldKey)) return fn();

  const nextHeld = new Set(currentHeld);
  nextHeld.add(heldKey);
  const runHeld = () => heldOwnerLocks.run(nextHeld, fn);

  const lockOptions = {
    ...OWNER_LOCK,
    service: `owner:${scope}`,
    identifier: `${ownerModel}:${ownerId}`,
  };
  const acquireOptions = {
    waitMs,
    onTimeout: () =>
      makeError({
        status: 409,
        message: `Another change to this ${ownerModel}'s ${scope} is still in progress; please retry`,
      }),
  };

  if (db.isInTxn()) return db.withLockUntilSettled(lockOptions, runHeld, acquireOptions);

  const lock = makeLock(lockOptions);
  await lock.acquire(acquireOptions);
  try {
    return await runHeld();
  } finally {
    await lock.release();
  }
};
