/**
 * @atlas
 * @kind client
 * @partOf infrastructure:prisma
 * @uses primitive:shared
 */

import { AsyncLocalStorage } from 'node:async_hooks';
import { columnName, fieldOf, hasColumn, modelOf, tableName } from '@inixiative/field-map';
import { withRawWhere } from '@inixiative/prisma-raw-where';
import { PrismaPg } from '@prisma/adapter-pg';
import type {
  AfterCommitFn,
  Db,
  FinallyFn,
  FindForUpdateOptions,
  OpenTransaction,
  Scope,
  ScopeContext,
} from '@template/db/clientTypes';
import { assertNoNestedWrites } from '@template/db/extensions/assertNoNestedWrites';
import {
  captureBridgedContext,
  hasHooksFor,
  runInBridgedContext,
} from '@template/db/extensions/hookRegistry';
import { mutationLifeCycleExtension } from '@template/db/extensions/mutationLifeCycle/mutationLifeCycleExtension';
import { softDeleteScopeExtension } from '@template/db/extensions/softDeleteScopeExtension';
import { telemetryExtension } from '@template/db/extensions/telemetryExtension';
import {
  closeTransactionRegistration,
  openTransactionRegistration,
  registrationProbe,
} from '@template/db/extensions/transactionRegistry';
import { Prisma, PrismaClient } from '@template/db/generated/client/client';
import { prismaMap } from '@template/db/generated/prismaMap';
import { auditActorContext } from '@template/db/lib/auditActorContext';
import { acquireFindForUpdateLock } from '@template/db/lock/acquireFindForUpdateLock';
import { lockKeyOf } from '@template/db/lock/lockKeyOf';
import { makeLock } from '@template/db/lock/makeLock';
import type { AcquireOptions, LockOptions, LockTarget } from '@template/db/lock/types';
import { withLockUntilSettled } from '@template/db/lock/withLockUntilSettled';
import { cacheAccessor } from '@template/db/redis/cache/telemetry/cacheAccessor';
import {
  type CacheOverlay,
  isWrittenInTransaction,
  newCacheOverlay,
} from '@template/db/redis/cache/transactionOverlay/cacheOverlay';
import { commitEntries } from '@template/db/redis/cache/transactionOverlay/commitEntries';
import { publishKeys } from '@template/db/redis/cache/transactionOverlay/publishKeys';
import { registerTestTracker } from '@template/db/test/testTracker';
import type { RuntimeDelegate } from '@template/db/utils/delegates';
import { hasDeletedAt } from '@template/db/utils/fieldMetadata';
import {
  type AccessorName,
  isAccessorName,
  toAccessor,
  toModelName,
} from '@template/db/utils/modelNames';
import { LogScope, log } from '@template/shared/logger';
import { incrementCounter } from '@template/shared/telemetry';
import {
  type ConcurrencyType,
  minimumConcurrencyLimitFor,
  runAllWithConcurrencyLimit,
  throwIfFailures,
} from '@template/shared/utils';
import { castArray } from '@template/shared/utils/castArray';
import { uuidv7 } from 'uuidv7';

const store = new AsyncLocalStorage<Scope>();

const newScope = (scopeId: string | null, scopeContext: ScopeContext | null): Scope => ({
  scopeId,
  scopeContext,
  openTransaction: null,
});

let __raw: Db | null = null;

// Every callback runs even when one throws, and a failure is logged, never thrown: the finally
// queue runs on the rollback path too, where rethrowing would mask the transaction's own error.
const drainFinally = async (openTransaction: OpenTransaction | null): Promise<void> => {
  if (!openTransaction?.finallyFns.length) return;
  const fns = openTransaction.finallyFns.splice(0);
  const results = await Promise.allSettled(fns.map((fn) => Promise.resolve().then(fn)));
  for (const result of results) {
    if (result.status === 'rejected')
      log.error('db.onFinally() callback failed', result.reason, LogScope.db);
  }
};

const parsePositiveInt = (raw: string | undefined): number | undefined => {
  if (!raw || !/^\d+$/.test(raw)) return undefined;
  const value = Number.parseInt(raw, 10);
  return value > 0 ? value : undefined;
};

const createClient = (): Db => {
  const max = parsePositiveInt(process.env.DB_POOL_MAX);
  // You would add read replicas here via additional $extends inside createClient
  // so app extensions run before withRawWhere lowers rawWhere leaves.
  return withRawWhere(
    new PrismaPg({
      connectionString: process.env.DATABASE_URL,
      allowExitOnIdle: true,
      ...(max !== undefined ? { max } : {}),
    }),
    (adapter) =>
      new PrismaClient({ adapter, log: [], transactionOptions: { timeout: 30_000 } })
        .$extends(telemetryExtension)
        .$extends(mutationLifeCycleExtension)
        .$extends(softDeleteScopeExtension()),
  ) as unknown as Db;
};

const dbMethods = {
  get raw() {
    if (!__raw) __raw = createClient();
    return __raw;
  },

  delegate: (model: string): RuntimeDelegate =>
    (db as unknown as Record<AccessorName, RuntimeDelegate>)[toAccessor(model)],

  scope: async <T>(
    scopeId: string | undefined,
    fn: () => Promise<T>,
    context?: ScopeContext,
  ): Promise<T> => {
    if (store.getStore()) return fn();
    // Await inside the store — a returned lazy thenable would otherwise execute after the scope exits.
    return store.run(newScope(scopeId ?? null, context ?? null), async () => await fn());
  },

  txn: async <T>(
    fn: () => Promise<T>,
    options?: { timeout?: number; maxWait?: number },
  ): Promise<T> => {
    const existing = store.getStore();
    if (existing?.openTransaction) return fn();

    const scope = existing ?? newScope(uuidv7(), null);
    // The caller frame is the last point at which async-local storage is reliable.
    const bridgedContext = captureBridgedContext();

    const run = async () => {
      let opened: OpenTransaction | null = null;
      let settled: { result: T; openTransaction: OpenTransaction };
      let cacheFailures: unknown[] = [];
      try {
        settled = await db.raw.$transaction(
          async (transactionClient) => {
            const openTransaction: OpenTransaction = {
              scope,
              client: transactionClient as Db,
              prismaTransactionId: null,
              afterCommitBatches: [],
              commitCollectors: new Map(),
              finallyFns: [],
              heldLocks: new Map(),
              settled: false,
              bridgedContext,
              cacheOverlay: newCacheOverlay(),
              transactionState: new Map(),
            };
            opened = openTransaction;
            scope.openTransaction = openTransaction;
            const registrationToken = openTransactionRegistration(openTransaction);
            try {
              // Tells the mutation extension which Prisma transaction id belongs to this transaction;
              // a write it cannot match to a registration is one db.txn() did not open.
              await openTransaction.client[registrationProbe.model].findFirst({
                where: { [registrationProbe.field]: registrationToken },
              });
              if (!openTransaction.prismaTransactionId) {
                throw new Error(
                  'db.txn() failed to register its transaction with the mutation extension — the mutationLifeCycle extension is missing from this client',
                );
              }
              return { result: await fn(), openTransaction };
            } finally {
              closeTransactionRegistration(registrationToken, openTransaction);
              scope.openTransaction = null;
            }
          },
          {
            ...(options?.timeout ? { timeout: options.timeout } : {}),
            ...(options?.maxWait ? { maxWait: options.maxWait } : {}),
          },
        );
        const overlay = settled.openTransaction.cacheOverlay;
        try {
          await publishKeys(commitEntries(overlay, [...overlay.written]));
        } catch (error) {
          cacheFailures = [error];
        }
      } finally {
        // why: after $transaction settles — the callback's own finally runs before the commit, and a
        // why: lock dropped there lets a waiter read pre-commit state — and before the on-commit
        // why: batches, so no waiter stalls behind slow side effects.
        if (opened) (opened as OpenTransaction).settled = true;
        await drainFinally(opened);
      }
      const { result, openTransaction } = settled;
      // Keys the transaction only read publish after the locks drop; a failure costs only the warm-up.
      const overlay = openTransaction.cacheOverlay;
      const warmEntries = commitEntries(
        overlay,
        [...overlay.values.keys()].filter((key) => !isWrittenInTransaction(overlay, key)),
      );
      try {
        await publishKeys(warmEntries);
      } catch (error) {
        for (const { key } of warmEntries) {
          log.error(`Failed to publish cache key ${key} after commit:`, error, LogScope.db);
          incrementCounter('cache.publish.failed', 1, { accessor: cacheAccessor(key) });
        }
      }

      // Batches belong to this transaction, so a nested db.txn (e.g. a mutation from inside an
      // onCommit handler) drains its own and a rollback discards these with the object.
      const batches = openTransaction.afterCommitBatches;
      const failures = [...cacheFailures];
      try {
        for (const batch of batches) {
          const results = await db.parallel(
            batch.fns.map((fn) => () => Promise.resolve(fn())),
            { concurrency: batch.concurrency, resolution: 'allSettled' },
          );

          throwIfFailures(
            'db.onCommit() callback failed',
            results.filter((result) => result.status === 'rejected').map((result) => result.reason),
          );
        }
      } catch (error) {
        failures.unshift(error);
      }
      throwIfFailures('db.txn() after-commit work failed', failures);
      return result;
    };

    return existing ? run() : store.run(scope, run);
  },

  onCommit: (
    callbacks: AfterCommitFn | AfterCommitFn[],
    types?: ConcurrencyType | ConcurrencyType[],
  ): void => {
    const openTransaction = store.getStore()?.openTransaction;
    if (!openTransaction) throw new Error('db.onCommit() requires db.txn()');
    const callbackList = castArray(callbacks);
    const typeList = types ? castArray(types) : undefined;
    openTransaction.afterCommitBatches.push({
      fns: callbackList,
      concurrency: minimumConcurrencyLimitFor(typeList),
      types: typeList,
    });
  },

  onCommitCollect: <T>(key: string, item: T, flush: (items: T[]) => Promise<void> | void): void => {
    const openTransaction = store.getStore()?.openTransaction;
    if (!openTransaction) throw new Error('db.onCommitCollect() requires db.txn()');
    const held = openTransaction.commitCollectors.get(key);
    if (held) {
      held.push(item);
      return;
    }
    const items: unknown[] = [item];
    openTransaction.commitCollectors.set(key, items);
    db.onCommit(() => flush(items as T[]));
  },

  onFinally: (callbacks: FinallyFn | FinallyFn[]): void => {
    const openTransaction = store.getStore()?.openTransaction;
    if (!openTransaction) throw new Error('db.onFinally() requires db.txn()');
    openTransaction.finallyFns.push(...castArray(callbacks));
  },

  parallel: async <T>(
    thunks: Array<() => Promise<T>>,
    options?: { concurrency?: number; resolution?: 'all' | 'allSettled' },
  ): Promise<T[] | PromiseSettledResult<T>[]> => {
    if (dbMethods.isInTxn()) {
      throw new Error(
        'db.parallel() cannot run inside a transaction — each branch runs in its own scope/txn, which would break the outer transaction atomicity',
      );
    }
    const parent = store.getStore();
    const inOwnScope = (thunk: () => Promise<T>) =>
      store.run(newScope(uuidv7(), parent?.scopeContext ?? null), thunk);
    if (options?.resolution === 'allSettled') {
      return runAllWithConcurrencyLimit(
        thunks.map((thunk) => async (): Promise<PromiseSettledResult<T>> => {
          try {
            return { status: 'fulfilled', value: await inOwnScope(thunk) };
          } catch (reason) {
            return { status: 'rejected', reason };
          }
        }),
        options.concurrency,
      );
    }
    return runAllWithConcurrencyLimit(
      thunks.map((thunk) => () => inOwnScope(thunk)),
      options?.concurrency,
    );
  },

  withDeleted: <T>(fn: () => T | Promise<T>): Promise<Awaited<T>> =>
    auditActorContext.withDeleted(fn),

  withoutDeleted: <T>(fn: () => T | Promise<T>): Promise<Awaited<T>> =>
    auditActorContext.withoutDeleted(fn),

  currentScopeId: (): string | null => store.getStore()?.scopeId ?? null,

  currentScopeContext: (): ScopeContext | null => store.getStore()?.scopeContext ?? null,

  isInTxn: (): boolean => !!store.getStore()?.openTransaction,

  cacheOverlay: (): CacheOverlay | null => store.getStore()?.openTransaction?.cacheOverlay ?? null,

  transactionState: (): Map<symbol, unknown> | null =>
    store.getStore()?.openTransaction?.transactionState ?? null,

  // Raw SELECT * ... ORDER BY "id" ASC FOR NO KEY UPDATE (the lock an UPDATE takes): other lockers,
  // updaters and deleters of the row wait, inserts of rows that reference it do not. `changesKey: true` takes FOR UPDATE.
  // Scalar columns only, no relations/includes; load related data separately.
  // A row that does not exist yet locks nothing, so find-then-create races; `upserting: true` fences
  // the where-key itself (see acquireFindForUpdateLock) and returns the rows it currently names. One
  // field may list values as `{ in: [...] }` to fence a batch of such rows, each under the key a
  // single-row fence on it takes. On a soft-delete model tombstones are locked but only not-deleted rows
  // return, unless inside db.withDeleted.
  findForUpdate: async <T = unknown>(
    model: string,
    where: Record<string, unknown>,
    options?: FindForUpdateOptions,
  ): Promise<T[]> => {
    const openTransaction = store.getStore()?.openTransaction;
    if (!openTransaction) throw new Error('db.findForUpdate() requires db.txn()');
    const predicates = Object.keys(where);
    if (!predicates.length) throw new Error('db.findForUpdate() requires at least one predicate');
    const modelName = toModelName(model);
    const meta = modelOf(prismaMap, modelName);
    if (!meta) throw new Error(`db.findForUpdate(): unknown model '${model}'`);
    const table = tableName(meta, modelName);
    // A predicate names a column (`@map` resolved); a relation or an unknown field is refused.
    const columnFor = (key: string): string => {
      const field = fieldOf(prismaMap, modelName, key);
      if (!field || !hasColumn(field))
        throw new Error(`db.findForUpdate(): unknown field '${key}' on model '${model}'`);
      return columnName(field, key);
    };
    const conds = predicates.map((key) => {
      const column = Prisma.raw(`"${columnFor(key)}"`);
      const value = where[key];
      if (value === undefined)
        throw new Error(`db.findForUpdate(): undefined predicate for ${key}`);
      if (
        value !== null &&
        typeof value === 'object' &&
        'in' in (value as Record<string, unknown>)
      ) {
        const list = (value as { in: unknown[] }).in;
        if (!Array.isArray(list))
          throw new Error(`db.findForUpdate(): the 'in' for '${key}' must be an array`);
        // why: an empty list locks nothing, which is what a batch caller with no rows means. Widening
        // why: to the whole table would be the one unrecoverable reading, and `IN ()` is a syntax error.
        if (!list.length) return Prisma.sql`1 = 0`;
        return Prisma.sql`${column} IN (${Prisma.join(list)})`;
      }
      return value === null ? Prisma.sql`${column} IS NULL` : Prisma.sql`${column} = ${value}`;
    });
    const notDeletedOnly = hasDeletedAt(modelName) && !auditActorContext.includesDeleted();
    if (options?.upserting)
      await acquireFindForUpdateLock(openTransaction, modelName, where, options.waitMs);
    const idColumnSql = Prisma.raw(`"${columnFor('id')}"`);
    const lockClause = Prisma.raw(options?.changesKey ? 'FOR UPDATE' : 'FOR NO KEY UPDATE');
    const locked = await db.$queryRaw<T[]>(
      Prisma.sql`SELECT * FROM ${Prisma.raw(`"${table}"`)} WHERE ${Prisma.join(conds, ' AND ')} ORDER BY ${idColumnSql} ASC ${lockClause}`,
    );
    // why: tombstones are locked too, so a revive in flight on the key is waited on, not raced
    if (!notDeletedOnly) return locked;
    const deletedAtColumn = columnFor('deletedAt');
    return locked.filter((row) => (row as Record<string, unknown>)[deletedAtColumn] == null);
  },

  withLock: async <T>(
    options: LockOptions & LockTarget,
    fn: () => Promise<T>,
    acquireOptions?: AcquireOptions,
  ): Promise<T> => {
    const openTransaction = store.getStore()?.openTransaction;
    if (openTransaction) return withLockUntilSettled(openTransaction, options, fn, acquireOptions);
    const lock = makeLock(options);
    try {
      if (!(await lock.acquire(acquireOptions)))
        throw new Error(`lock ${lockKeyOf(options)} is held by another holder`);
      return await fn();
    } finally {
      await lock.release();
    }
  },

  withLockUntilSettled: async <T>(
    options: LockOptions & LockTarget,
    fn: () => Promise<T>,
    acquireOptions?: AcquireOptions,
  ): Promise<T> => {
    const openTransaction = store.getStore()?.openTransaction;
    if (!openTransaction) throw new Error('db.withLockUntilSettled() requires db.txn()');
    return withLockUntilSettled(openTransaction, options, fn, acquireOptions);
  },
};

// Re-enters the caller's scope first, so the ambient db proxy resolves to the executing transaction
// for the whole callee subtree, then each provider's captured context inside it.
export const runInTransactionContext = <T>(openTransaction: OpenTransaction, fn: () => T): T =>
  store.run(openTransaction.scope, () => runInBridgedContext(openTransaction.bridgedContext, fn));

// A bare hooked mutation opens its db.txn here, in the caller's frame, where async-local storage
// is still reliable; db.raw skips the whole life cycle.
const HOOKED_MUTATION_OPS = new Set([
  'create',
  'createManyAndReturn',
  'update',
  'updateManyAndReturn',
  'upsert',
  'delete',
  'deleteMany',
]);

const bareDelegates = new Map<string | symbol, unknown>();

const bareDelegate = (model: string | symbol): unknown => {
  const cached = bareDelegates.get(model);
  if (cached) return cached;

  const target = (db.raw as unknown as Record<string | symbol, unknown>)[model];
  if (!target || typeof target !== 'object' || typeof model !== 'string' || !isAccessorName(model))
    return target;
  const modelName = toModelName(model);

  const delegate = new Proxy(target as Record<string, unknown>, {
    get(t, op) {
      const member = t[op as string];
      if (typeof member !== 'function' || !HOOKED_MUTATION_OPS.has(op as string)) return member;
      return async (args: unknown) => {
        if (!hasHooksFor(modelName)) {
          assertNoNestedWrites(modelName, args);
          return (member as (a: unknown) => Promise<unknown>).call(t, args);
        }
        return dbMethods.txn(() => {
          const live = (
            db as unknown as Record<
              string | symbol,
              Record<string, (a: unknown) => Promise<unknown>>
            >
          )[model];
          return live[op as string]!(args);
        });
      };
    },
  });
  bareDelegates.set(model, delegate);
  return delegate;
};

export const db: Db = new Proxy({} as Db, {
  get(_, prop: string) {
    if (prop in dbMethods) return (dbMethods as Record<string, unknown>)[prop];
    const openTransaction = store.getStore()?.openTransaction;
    if (openTransaction)
      return (openTransaction.client as unknown as Record<string, unknown>)[prop];
    return bareDelegate(prop);
  },
});

// Every process that loads the client in a test environment tracks the tables it writes, so a test
// never registers the tracker itself and can't forget to. Outside test this is a no-op.
registerTestTracker();
