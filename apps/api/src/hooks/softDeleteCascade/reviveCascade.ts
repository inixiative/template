/**
 * @atlas
 * @kind service
 * @partOf infrastructure:prisma
 * @uses none
 */
import { fieldOf } from '@inixiative/field-map';
import { andWhere, orWhere } from '@inixiative/json-rules';
import { db, isHardDeletedOnTombstone } from '@template/db';
import { prismaMap } from '@template/db/generated/prismaMap';
import { compact, uniq } from 'lodash-es';
import {
  childRelations,
  type ParentRelation,
  parentRelations,
} from '#/hooks/softDeleteCascade/childRelations';
import { type CascadeRow, fkWhere } from '#/hooks/softDeleteCascade/fkWhere';
import { REGENERATE_ON_REVIVE } from '#/hooks/softDeleteCascade/regenerateOnRevive';
import { reviveOrder } from '#/hooks/softDeleteCascade/reviveGraph';
import { reviveModelRows } from '#/hooks/softDeleteCascade/reviveModelRows';

type ActiveReviveCascade = {
  deletedAtKey: string;
  suppressingModel: string | null;
  afterReviveCallbacks: (() => Promise<void>)[];
};

const REVIVE_CASCADE_STATE_KEY = Symbol('softDeleteCascade:activeRevive');

const activeReviveCascade = (): ActiveReviveCascade | undefined =>
  db.transactionState()?.get(REVIVE_CASCADE_STATE_KEY) as ActiveReviveCascade | undefined;

// ISO string preserves millisecond precision (Date#toString drops milliseconds).
export const deletedAtKey = (deletedAt: unknown): string =>
  deletedAt instanceof Date ? deletedAt.toISOString() : String(deletedAt);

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

const resetRevivedUsersTwoFactorFlag = async (rows: CascadeRow[]) => {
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
  revivedByModel: Map<string, CascadeRow[]>,
): Record<string, unknown> | undefined => {
  const clauses = compact(
    parentRelations(model).map((parent) => {
      const parentRows = revivedByModel.get(parent.parentModel);
      return parentRows?.length ? fkWhere(parent, parentRows) : undefined;
    }),
  );
  return clauses.length ? orWhere(clauses) : undefined;
};

const regenerateDerivedChildren = async (revivedByModel: Map<string, CascadeRow[]>) => {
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
  rootRows: CascadeRow[],
  priorDeletedAt: unknown,
) => {
  const key = deletedAtKey(priorDeletedAt);
  const existing = activeReviveCascade();
  if (existing && existing.deletedAtKey === key && existing.suppressingModel === rootModel) return;

  const txnState = db.transactionState();
  const active: ActiveReviveCascade = {
    deletedAtKey: key,
    suppressingModel: null,
    afterReviveCallbacks: [],
  };
  txnState?.set(REVIVE_CASCADE_STATE_KEY, active);

  try {
    const revivedByModel = new Map<string, CascadeRow[]>([[rootModel, rootRows]]);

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
      let revived: CascadeRow[];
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
