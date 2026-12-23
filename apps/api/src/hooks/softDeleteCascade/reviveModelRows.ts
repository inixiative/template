/**
 * @atlas
 * @kind service
 * @partOf infrastructure:prisma
 * @uses none
 */
import { fieldOf } from '@inixiative/field-map';
import { andWhere } from '@inixiative/json-rules';
import { db, type SingletonOnReviveRule, singletonOnReviveRule } from '@template/db';
import { prismaMap } from '@template/db/generated/prismaMap';
import { recordFromKeys } from '@template/shared/utils/recordFromKeys';
import { uniqMap } from '@template/shared/utils/uniqMap';
import { chunk, pick, uniqBy } from 'es-toolkit';
import { HOOK_FETCH_CHUNK_SIZE } from '#/hooks/shared/hookRows';
import { type CascadeRow, tupleKey } from '#/hooks/softDeleteCascade/fkWhere';

const matchesNotDeletedSingleton = (row: CascadeRow, rule: SingletonOnReviveRule): boolean =>
  row.deletedAt == null && Object.is(row[rule.singletonField], rule.singletonValue);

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
  const scopeSelect = recordFromKeys(rule.scopeFields, () => true as const);
  const candidates = (await db.withDeleted(() =>
    db.delegate(model).findMany({
      where: andWhere([
        reviveWhere,
        { [rule.singletonField]: rule.singletonValue },
        ...nonNullScopes,
      ]),
      select: { id: true, ...scopeSelect },
      orderBy: { id: 'asc' },
    }),
  )) as CascadeRow[];
  if (!candidates.length) return [];

  const notDeletedSingletons: CascadeRow[] = [];
  const [singleScope] = rule.scopeFields;
  if (rule.scopeFields.length === 1 && singleScope) {
    const sortedValues = uniqMap(candidates, (row) => row[singleScope]).sort((a, b) =>
      String(a).localeCompare(String(b)),
    );
    for (const batch of chunk(sortedValues, HOOK_FETCH_CHUNK_SIZE)) {
      const locked = await db.findForUpdate<CascadeRow>(
        model,
        { [singleScope]: { in: batch } },
        { upserting: true },
      );
      notDeletedSingletons.push(...locked.filter((row) => matchesNotDeletedSingleton(row, rule)));
    }
  } else {
    const distinctTuples = uniqBy(
      candidates.map((row) => pick(row, rule.scopeFields)),
      (tuple) => tupleKey(tuple, rule.scopeFields),
    ).sort((a, b) => tupleKey(a, rule.scopeFields).localeCompare(tupleKey(b, rule.scopeFields)));
    for (const tuple of distinctTuples) {
      const locked = await db.findForUpdate<CascadeRow>(model, tuple, { upserting: true });
      notDeletedSingletons.push(...locked.filter((row) => matchesNotDeletedSingleton(row, rule)));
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
export const reviveModelRows = async (
  model: string,
  reviveWhere: Record<string, unknown>,
): Promise<CascadeRow[]> => {
  const rule = singletonOnReviveRule(model);
  const demotedIds = rule ? await fetchCollidingSingletonIds(model, reviveWhere, rule) : [];

  const demoted: CascadeRow[] = [];
  if (rule && demotedIds.length) {
    for (const batch of chunk(demotedIds, HOOK_FETCH_CHUNK_SIZE)) {
      const updated = (await db.withDeleted(() =>
        db.delegate(model).updateManyAndReturn({
          where: andWhere([reviveWhere, { id: { in: batch } }]),
          data: { deletedAt: null, [rule.singletonField]: rule.demotedValue },
        }),
      )) as CascadeRow[];
      demoted.push(...updated);
    }
  }

  const preserved = (await db.withDeleted(() =>
    db.delegate(model).updateManyAndReturn({
      where: reviveWhere,
      data: { deletedAt: null },
    }),
  )) as CascadeRow[];

  return [...demoted, ...preserved];
};
