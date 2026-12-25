/**
 * @atlas
 * @kind utils
 * @partOf feature:auditLogs, feature:webhooks, primitive:caching
 */
import {
  applyWriteDataOverPreviousRow,
  DbAction,
  db,
  type HookOptions,
  isModelName,
  isNoOpUpdate,
  type ManyAction,
  type ModelName,
  NOOP_FIELDS,
  type SingleAction,
} from '@template/db';
import { castArray } from '@template/shared/utils/castArray';
import { chunk, isPlainObject, keyBy } from 'es-toolkit';

export type HookRow = Record<string, unknown>;
type HookEntityRow = HookRow & { id?: string; deletedAt?: Date | null };

export const HOOK_FETCH_CHUNK_SIZE = 2_000;

export const CREATE_ACTIONS: DbAction[] = [DbAction.create, DbAction.createManyAndReturn];

export const UPDATE_ACTIONS: DbAction[] = [DbAction.update, DbAction.updateManyAndReturn];

export const UPDATE_AND_UPSERT_ACTIONS: DbAction[] = [...UPDATE_ACTIONS, DbAction.upsert];

export const WRITE_ACTIONS: DbAction[] = [...CREATE_ACTIONS, ...UPDATE_AND_UPSERT_ACTIONS];

export const ALL_MUTATION_ACTIONS: DbAction[] = [
  ...WRITE_ACTIONS,
  DbAction.delete,
  DbAction.deleteMany,
];

// Chunked id lookup under the default deletion scope (restores the scope even if the caller
// opened db.withDeleted, so hooks rely on the deletion scope rather than hand-writing deletedAt).
export const fetchRowsById = async <T extends { id: string }>(
  model: ModelName,
  ids: string[],
  select?: Record<string, true>,
): Promise<Record<string, T>> => {
  if (!ids.length) return {};
  return db.withoutDeleted(async () => {
    const rows: T[] = [];
    for (const batch of chunk(ids, HOOK_FETCH_CHUNK_SIZE)) {
      rows.push(
        ...((await db.delegate(model).findMany({
          where: { id: { in: batch } },
          select,
        })) as T[]),
      );
    }
    return keyBy(rows, (item) => item.id);
  });
};

export const isManyAction = (action: DbAction): action is ManyAction =>
  action === DbAction.createManyAndReturn ||
  action === DbAction.updateManyAndReturn ||
  action === DbAction.deleteMany;

export const isDeleteAction = (action: DbAction): action is DbAction.delete | DbAction.deleteMany =>
  action === DbAction.delete || action === DbAction.deleteMany;

const isUpdateAction = (action: DbAction): boolean =>
  action === DbAction.update || action === DbAction.updateManyAndReturn;

export const changedPairs = (
  options: HookOptions,
  { skipNoOp = false }: { skipNoOp?: boolean } = {},
): { result?: HookEntityRow; previous?: HookEntityRow }[] => {
  let pairs: { result?: HookEntityRow; previous?: HookEntityRow }[];

  if (isManyAction(options.action)) {
    const { result, previous } = options as HookOptions & { action: ManyAction };
    const results = (result ?? []) as HookEntityRow[];
    const previousList = (previous ?? []) as HookEntityRow[];
    const previousById = keyBy(previousList, (item) => String(item.id));
    pairs =
      results.length > 0
        ? results.map((row) => ({
            result: row,
            previous: row.id ? previousById[row.id] : undefined,
          }))
        : previousList.map((row) => ({ previous: row }));
  } else {
    const { result, previous } = options as HookOptions & { action: SingleAction };
    const row = result as HookEntityRow | undefined;
    const prev = previous as HookEntityRow | undefined;
    pairs = row || prev ? [{ result: row, previous: prev }] : [];
  }

  if (skipNoOp && isUpdateAction(options.action)) {
    return pairs.filter(
      ({ result, previous }) =>
        !result || !isNoOpUpdate(options.model, result, previous, NOOP_FIELDS),
    );
  }
  return pairs;
};

export const rowsBeingWritten = ({ action, args }: HookOptions): HookRow[] => {
  const { data, create, update } = (args ?? {}) as {
    data?: unknown;
    create?: unknown;
    update?: unknown;
  };
  const written = action === DbAction.upsert ? [create, update] : castArray(data);
  return written.filter((row): row is HookRow => isPlainObject(row));
};

export const rowsAfterWrite = <T = HookRow>({
  model,
  action,
  args,
  previous,
}: HookOptions<T>): Partial<T>[] => {
  const { data, create, update } = (isPlainObject(args) ? args : {}) as Record<string, unknown>;
  const project = (prev: unknown, write: unknown): Partial<T> =>
    applyWriteDataOverPreviousRow(
      isPlainObject(prev) ? (prev as HookRow) : undefined,
      isPlainObject(write) ? (write as HookRow) : {},
      { model: isModelName(model) ? model : undefined },
    ) as Partial<T>;

  switch (action) {
    case DbAction.create:
    case DbAction.createManyAndReturn:
      return castArray(data)
        .filter((row): row is HookRow => isPlainObject(row))
        .map((row) => project(undefined, row));
    case DbAction.update:
      return [project(previous, data)];
    case DbAction.updateManyAndReturn:
      return castArray(previous ?? []).map((row) => project(row, data));
    case DbAction.upsert:
      return [previous ? project(previous, update) : project(undefined, create)];
    default:
      return [];
  }
};

export const updateDataBeingWritten = ({ action, args }: HookOptions): HookRow | undefined => {
  if (!UPDATE_AND_UPSERT_ACTIONS.includes(action)) return undefined;
  const { data, update } = (args ?? {}) as { data?: unknown; update?: unknown };
  const updateData = action === DbAction.upsert ? update : data;
  return isPlainObject(updateData) ? (updateData as HookRow) : undefined;
};
