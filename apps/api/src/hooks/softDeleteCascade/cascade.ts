/**
 * @atlas
 * @kind service
 * @partOf infrastructure:prisma
 * @uses none
 */
import { fieldOf } from '@inixiative/field-map';
import { andWhere, orWhere } from '@inixiative/json-rules';
import {
  db,
  isHardDeletedOnTombstone,
  type SingletonOnReviveRule,
  singletonOnReviveRule,
} from '@template/db';
import { prismaMap } from '@template/db/generated/prismaMap';
import { chunk, compact, uniq, uniqBy } from 'lodash-es';
import {
  type ChildRelation,
  childRelations,
  type ParentRelation,
  parentRelations,
  reviveOrder,
} from '#/hooks/softDeleteCascade/childRelations';
import {
  CLOSE_ON_PARENT_DELETE,
  closeChildren,
} from '#/hooks/softDeleteCascade/closeOnParentDelete';
import { REGENERATE_ON_REVIVE } from '#/hooks/softDeleteCascade/regenerateOnRevive';

type Row = Record<string, unknown>;

type RelationKeys = Pick<ChildRelation, 'fromFields' | 'toFields' | 'arm'>;

type ActiveReviveCascade = {
  stampKey: string;
  suppressingModel: string | null;
  afterReviveCallbacks: (() => Promise<void>)[];
};

const REVIVE_CASCADE_STATE_KEY = Symbol('softDeleteCascade:activeRevive');
const REVIVE_CHUNK_SIZE = 2_000;

const activeReviveCascade = (): ActiveReviveCascade | undefined =>
  db.transactionState()?.get(REVIVE_CASCADE_STATE_KEY) as ActiveReviveCascade | undefined;

// ISO string preserves millisecond precision (Date#toString drops milliseconds).
export const stampKey = (stamp: unknown): string =>
  stamp instanceof Date ? stamp.toISOString() : String(stamp);

// Defers post-revive repair hooks (e.g. ownerRootArtifact) until the enclosing revive cascade
// finishes reviving soft-deletable descendants, so original tombstoned rows revive first.
export const runAfterReviveCascade = async (callback: () => Promise<void>): Promise<void> => {
  const active = activeReviveCascade();
  if (active) {
    active.afterReviveCallbacks.push(callback);
    return;
  }
  await callback();
};

const tupleKey = (row: Row, fields: readonly string[]): string =>
  JSON.stringify(fields.map((field) => row[field]));

// One predicate for every parent in the batch: `fk IN (...)` for a single-column relation, an OR of
// deduplicated tuples for a composite one. No parent carrying a key means nothing to reach.
const fkWhere = (relation: RelationKeys, rows: Row[]): Record<string, unknown> | undefined => {
  if (!rows.length) return undefined;
  const [from] = relation.fromFields;
  if (relation.fromFields.length === 1 && from) {
    const keys = uniq(
      rows.map((row) => row[relation.toFields[0] ?? 'id']).filter((key) => key != null),
    );
    return keys.length ? { ...relation.arm, [from]: { in: keys } } : undefined;
  }
  const tuples = uniqBy(
    rows.flatMap((row) => {
      const values = relation.toFields.map((toField) => row[toField]);
      if (values.some((value) => value == null)) return [];
      return [Object.fromEntries(relation.fromFields.map((col, i) => [col, values[i]]))];
    }),
    (tuple) => tupleKey(tuple, relation.fromFields),
  );
  return tuples.length ? andWhere([relation.arm, orWhere(tuples)]) : undefined;
};

// Depth-first: deleteMany is not one of the hook's actions, so a hard delete does not re-enter the
// cascade and everything below it would fall to raw FK behavior.
const hardDelete = async (model: string, where: Record<string, unknown>) => {
  const doomed = (await db.delegate(model).findMany({ where, select: { id: true } })) as {
    id: string;
  }[];
  if (doomed.length) {
    const ids = doomed.map((row) => row.id);
    for (const child of childRelations(model)) {
      if (!isHardDeletedOnTombstone(child.model)) continue;
      const [from] = child.fromFields;
      if (child.fromFields.length === 1 && from)
        await hardDelete(child.model, { ...child.arm, [from]: { in: ids } });
    }
  }
  await db.delegate(model).deleteMany({ where });
};

// Every parent in `rows` shares one tombstone stamp; each child table is walked once for the batch.
export const tombstoneChildren = async (model: string, rows: Row[], deletedAt: unknown) => {
  for (const child of childRelations(model)) {
    const where = fkWhere(child, rows);
    if (!where) continue;
    const closes = CLOSE_ON_PARENT_DELETE[child.model];
    if (closes) {
      await closeChildren(child.model, where, closes);
    } else if (isHardDeletedOnTombstone(child.model)) {
      await hardDelete(child.model, where);
    } else if (child.hasDeletedAt) {
      await db.delegate(child.model).updateManyAndReturn({
        where: { ...where, deletedAt: null },
        data: { deletedAt },
      });
    }
  }
};

const resetRevivedUsersTwoFactorFlag = async (rows: Row[]) => {
  const userIds = rows.map((row) => row.id).filter((id): id is string => typeof id === 'string');
  if (!userIds.length) return;
  await db.user.updateManyAndReturn({
    where: { id: { in: userIds }, twoFactorEnabled: true },
    data: { twoFactorEnabled: false, jwtVersion: { increment: 1 } },
  });
};

// Guards a single soft-deletable parent relation: the parent must be not-deleted whenever the
// relation applies to the row (matching polymorphic arm + non-null FK columns).
const parentNotDeletedWhere = (model: string, parent: ParentRelation): Record<string, unknown> => {
  const notApplicable: Record<string, unknown>[] = [];
  for (const [axisField, armValue] of Object.entries(parent.arm)) {
    if (fieldOf(prismaMap, model, axisField)?.isRequired !== true) {
      notApplicable.push({ [axisField]: null });
    }
    notApplicable.push({ [axisField]: { not: armValue } });
  }
  for (const fk of parent.fromFields) {
    if (fieldOf(prismaMap, model, fk)?.isRequired !== true) {
      notApplicable.push({ [fk]: null });
    }
  }
  const parentNotDeleted = { [parent.field]: { is: { deletedAt: null } } };
  return orWhere([...notApplicable, parentNotDeleted]);
};

const allParentsNotDeletedWhere = (model: string): Record<string, unknown>[] =>
  parentRelations(model)
    .filter((parent) => parent.hasDeletedAt)
    .map((parent) => parentNotDeletedWhere(model, parent));

const revivedParentsWhere = (
  model: string,
  revivedByModel: Map<string, Row[]>,
): Record<string, unknown> | undefined => {
  const clauses = compact(
    parentRelations(model).map((parent) => {
      const parentRows = revivedByModel.get(parent.parentModel);
      return parentRows?.length ? fkWhere(parent, parentRows) : undefined;
    }),
  );
  return clauses.length ? orWhere(clauses) : undefined;
};

// Locks candidate singleton scopes inside the transaction (preventing concurrent TOCTOU races
// against sibling promotions or revivals) and returns the IDs of candidates that would collide
// with an already not-deleted row or an earlier candidate in the same batch.
const fetchCollidingSingletonIds = async (
  model: string,
  reviveWhere: Record<string, unknown>,
  rule: SingletonOnReviveRule,
): Promise<string[]> => {
  const nonNullScopes = rule.scopeFields
    .filter((field) => fieldOf(prismaMap, model, field)?.isRequired !== true)
    .map((field) => ({ [field]: { not: null } }));
  const scopeSelect = Object.fromEntries(rule.scopeFields.map((field) => [field, true]));
  const candidates = (await db.delegate(model).findMany({
    where: andWhere([
      reviveWhere,
      { [rule.singletonField]: rule.singletonValue },
      ...nonNullScopes,
    ]),
    select: { id: true, ...scopeSelect },
    orderBy: { id: 'asc' },
  })) as Row[];
  if (!candidates.length) return [];

  const notDeletedSingletons: Row[] = [];
  const [singleScope] = rule.scopeFields;
  if (rule.scopeFields.length === 1 && singleScope) {
    const sortedValues = uniq(candidates.map((row) => row[singleScope])).sort((a, b) =>
      String(a).localeCompare(String(b)),
    );
    for (const batch of chunk(sortedValues, REVIVE_CHUNK_SIZE)) {
      const locked = await db.findForUpdate<Row>(
        model,
        { [singleScope]: { in: batch } },
        { upserting: true },
      );
      notDeletedSingletons.push(
        ...locked.filter(
          (row) =>
            row.deletedAt == null && Object.is(row[rule.singletonField], rule.singletonValue),
        ),
      );
    }
  } else {
    const distinctTuples = uniqBy(
      candidates.map((row) =>
        Object.fromEntries(rule.scopeFields.map((field) => [field, row[field]])),
      ),
      (tuple) => tupleKey(tuple, rule.scopeFields),
    ).sort((a, b) => tupleKey(a, rule.scopeFields).localeCompare(tupleKey(b, rule.scopeFields)));
    for (const tuple of distinctTuples) {
      const locked = await db.findForUpdate<Row>(model, tuple, { upserting: true });
      notDeletedSingletons.push(
        ...locked.filter(
          (row) =>
            row.deletedAt == null && Object.is(row[rule.singletonField], rule.singletonValue),
        ),
      );
    }
  }

  const takenScopes = new Set(notDeletedSingletons.map((row) => tupleKey(row, rule.scopeFields)));
  const demotedIds: string[] = [];
  for (const candidate of candidates) {
    if (typeof candidate.id !== 'string') continue;
    const key = tupleKey(candidate, rule.scopeFields);
    if (takenScopes.has(key)) {
      demotedIds.push(candidate.id);
    } else {
      takenScopes.add(key);
    }
  }
  return demotedIds;
};

// Demoted rows are revived first (chunked by `id IN (...)` with `demotedValue`), which clears
// their `deletedAt` without claiming the singleton slot; the remaining rows then match
// `reviveWhere` directly without needing an unbounded `id NOT IN (...)` clause.
const reviveModelRows = async (
  model: string,
  reviveWhere: Record<string, unknown>,
): Promise<Row[]> => {
  const rule = singletonOnReviveRule(model);
  const demotedIds = rule ? await fetchCollidingSingletonIds(model, reviveWhere, rule) : [];

  const demoted: Row[] = [];
  if (rule && demotedIds.length) {
    for (const batch of chunk(demotedIds, REVIVE_CHUNK_SIZE)) {
      const updated = (await db.delegate(model).updateManyAndReturn({
        where: andWhere([reviveWhere, { id: { in: batch } }]),
        data: { deletedAt: null, [rule.singletonField]: rule.demotedValue },
      })) as Row[];
      demoted.push(...updated);
    }
  }

  const preserved = (await db.delegate(model).updateManyAndReturn({
    where: reviveWhere,
    data: { deletedAt: null },
  })) as Row[];

  return [...demoted, ...preserved];
};

const regenerateDerivedChildren = async (revivedByModel: Map<string, Row[]>) => {
  for (const [parentModel, parentRows] of revivedByModel.entries()) {
    const derivedModels = uniq(
      childRelations(parentModel)
        .filter((child) => isHardDeletedOnTombstone(child.model))
        .map((child) => child.model),
    );
    for (const childModel of derivedModels) {
      await REGENERATE_ON_REVIVE[childModel as keyof typeof REGENERATE_ON_REVIVE]?.(
        parentModel,
        parentRows,
      );
    }
  }
};

// Topological parents-before-children revive cascade:
// 1. Suppresses depth-first softDeleteCascade re-entry for the model currently being revived
//    (tracked on `db.transactionState()`, immune to Prisma continuation ALS loss) so multi-parent
//    diamonds revive all reachable parents before their join rows.
// 2. Requires every applicable soft-deletable parent of a reviving child to be not-deleted,
//    preventing revival under another independently tombstoned parent.
// 3. Locks singleton scopes and demotes colliding conditional singletons (`SINGLETON_ON_REVIVE`)
//    instead of throwing a unique constraint error.
// 4. Drains deferred post-revive repair hooks (e.g. ownerRootArtifact) after soft-deletable rows
//    revive and before `REGENERATE_ON_REVIVE` rebuilds hard-deleted derived rows.
export const reviveCascade = async (
  rootModel: string,
  rootRows: Row[],
  priorDeletedAt: unknown,
) => {
  const key = stampKey(priorDeletedAt);
  const existing = activeReviveCascade();
  if (existing && existing.stampKey === key && existing.suppressingModel === rootModel) return;

  const txnState = db.transactionState();
  const active: ActiveReviveCascade = {
    stampKey: key,
    suppressingModel: null,
    afterReviveCallbacks: [],
  };
  txnState?.set(REVIVE_CASCADE_STATE_KEY, active);

  try {
    const revivedByModel = new Map<string, Row[]>([[rootModel, rootRows]]);

    for (const model of reviveOrder()) {
      if (model === rootModel) continue;
      const parentsFilter = revivedParentsWhere(model, revivedByModel);
      if (!parentsFilter) continue;
      const reviveWhere = andWhere([
        { deletedAt: priorDeletedAt },
        parentsFilter,
        ...allParentsNotDeletedWhere(model),
      ]);
      active.suppressingModel = model;
      let revived: Row[];
      try {
        revived = await reviveModelRows(model, reviveWhere);
      } finally {
        active.suppressingModel = null;
      }
      if (revived.length) revivedByModel.set(model, revived);
    }

    const revivedUsers = revivedByModel.get('User');
    if (revivedUsers?.length) await resetRevivedUsersTwoFactorFlag(revivedUsers);

    while (active.afterReviveCallbacks.length > 0) {
      const callback = active.afterReviveCallbacks.shift();
      if (callback) await callback();
    }

    await regenerateDerivedChildren(revivedByModel);
  } finally {
    if (txnState?.get(REVIVE_CASCADE_STATE_KEY) === active) {
      txnState.delete(REVIVE_CASCADE_STATE_KEY);
    }
  }
};
