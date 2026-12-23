/**
 * @atlas
 * @kind hook
 * @partOf infrastructure:prisma
 * @uses feature:email, feature:segment
 */
import {
  assertRuleReferencesExist,
  type HookOptions,
  HookTiming,
  RuleReferenceError,
  registerDbHook,
  syncRuleReferenceEdges,
} from '@template/db';
import type { RuleReferenceSourceModel } from '@template/db/generated/client/enums';
import type { RuleReference } from '@template/shared/rules';
import { castArray } from '@template/shared/utils/castArray';
import { isEqualValue } from '@template/shared/utils/isEqualValue';
import { compact, keyBy } from 'es-toolkit';
import {
  isRuleReferenceSourceModel,
  RULE_REFERENCE_SURFACES,
  type RuleReferenceReading,
} from '#/hooks/ruleReference/surfaces';
import { type HookRow, WRITE_ACTIONS } from '#/hooks/shared/hookRows';

type SourceRow = HookRow & { id: string };

const UNREFERENCED: { references: RuleReference[]; judged: RuleReferenceReading } = {
  references: [],
  judged: { references: [], scopes: [], dynamic: [] },
};

const rowsOf = (value: unknown): SourceRow[] =>
  compact(castArray(value) as (HookRow | undefined)[]).filter(
    (row): row is SourceRow => typeof row.id === 'string',
  );

const changedColumns = (
  row: HookRow,
  before: HookRow | undefined,
  columns: readonly string[],
): string[] => columns.filter((column) => !before || !isEqualValue(before[column], row[column]));

const touchedRows = (
  previous: unknown,
  result: unknown,
  columns: readonly string[],
): SourceRow[] => {
  const before = keyBy(rowsOf(previous), (item) => item.id);
  return rowsOf(result).filter((row) =>
    columns.some((column) => !isEqualValue(before[row.id]?.[column], row[column])),
  );
};

/** Makes each source's edges match the rule in its row as written. Mirrors only; never refuses. */
export const syncRuleReferences = async (model: string, rows: HookRow[]): Promise<void> => {
  if (!isRuleReferenceSourceModel(model)) return;
  const surface = RULE_REFERENCE_SURFACES[model];
  for (const row of rowsOf(rows)) {
    const { references } =
      row.deletedAt == null ? await surface.fetchRuleReferencesOfRow(row, []) : UNREFERENCED;
    await syncRuleReferenceEdges({ model, id: row.id }, references);
  }
};

const assertChangedRuleReferencesExist = async (
  model: RuleReferenceSourceModel,
  rows: SourceRow[],
  previous: SourceRow[],
): Promise<void> => {
  const surface = RULE_REFERENCE_SURFACES[model];
  const before = keyBy(previous, (item) => item.id);
  for (const row of rows) {
    if (row.deletedAt != null) continue;
    const { judged } = await surface.fetchRuleReferencesOfRow(
      row,
      changedColumns(row, before[row.id], surface.columns),
    );
    const [unchecked] = judged.dynamic;
    if (unchecked)
      throw new RuleReferenceError(
        `rule names a ${unchecked.model} by a value read at evaluation (${unchecked.path}); name it by id`,
      );
    await assertRuleReferencesExist(judged.scopes, judged.references);
  }
};

export const registerRuleReferenceHook = () => {
  registerDbHook(
    'ruleReference',
    Object.keys(RULE_REFERENCE_SURFACES),
    HookTiming.after,
    WRITE_ACTIONS,
    async ({ model, previous, result }: HookOptions) => {
      if (!isRuleReferenceSourceModel(model)) return;
      const touched = touchedRows(previous, result, RULE_REFERENCE_SURFACES[model].columns);
      if (!touched.length) return;
      await assertChangedRuleReferencesExist(model, touched, rowsOf(previous));
      await syncRuleReferences(model, touched);
    },
  );
};
