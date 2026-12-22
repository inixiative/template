/**
 * @atlas
 * @kind registry
 * @partOf infrastructure:prisma
 * @uses infrastructure:prisma, feature:inquiry
 */
import {
  andWhere,
  type Categorization,
  type Condition,
  categorize,
  executePrismaPlan,
  Operator,
  toPrisma,
} from '@inixiative/json-rules';
import { db, type ModelName } from '@template/db';
import { prismaMap } from '@template/db/generated/prismaMap';
import { cancelInquiry } from '#/modules/inquiry/services/cancelInquiry';
import { inquiryCancellation } from '#/modules/inquiry/services/inquiryCancellation';
import type { Inquiry } from '#/modules/inquiry/services/types';
import { inquiryTerminalStatuses } from '#/modules/inquiry/validations/validateInquiryStatus';

export type CloseOnParentDeleteRule = {
  categorization: Categorization;
  close?: (row: Record<string, unknown>, data: Record<string, unknown>) => Promise<unknown>;
};

// Children a parent's delete closes instead of burying, keyed by the child. Each child row is put in
// a category; a row whose category is a field/value map gets it written (or passed to its closer), a row with none is left.
// Nothing is tombstoned, so every row stays not-deleted as the record of what happened. Every parent of a
// model listed here must be soft-delete only (validateDeleteBehavior), so a hard delete can never
// take the record with it.
export const CLOSE_ON_PARENT_DELETE: Record<string, CloseOnParentDeleteRule> = {
  // An open inquiry whose party is gone can no longer be answered: it is canceled (Aron, 2026-11-16).
  Inquiry: {
    categorization: {
      cases: [
        {
          if: { field: 'status', operator: Operator.notIn, value: inquiryTerminalStatuses },
          then: { value: inquiryCancellation },
        },
      ],
    },
    close: (row) => cancelInquiry(row as Inquiry),
  },
};

export const isClosedOnParentDelete = (model: string): boolean =>
  Object.hasOwn(CLOSE_ON_PARENT_DELETE, model);

const isNullValue = (then: unknown): boolean =>
  then === null ||
  (typeof then === 'object' && then !== null && 'value' in then && then.value === null);

/**
 * Compiles a `CLOSE_ON_PARENT_DELETE` categorization into a Prisma `where` over `baseWhere`, so
 * both `closeChildren` (writes) and `fetchDeleteImpact` (counts) target the exact same rows in SQL.
 * Returns `null` when no case in the categorization can produce a write.
 */
export const fetchCloseOnParentDeleteWhere = async (
  model: string,
  rule: CloseOnParentDeleteRule,
  baseWhere: Record<string, unknown>,
): Promise<Record<string, unknown> | null> => {
  if (rule.categorization.default !== undefined && !isNullValue(rule.categorization.default)) {
    return baseWhere;
  }
  const conditions: Condition[] = rule.categorization.cases
    .filter((entry) => !isNullValue(entry.then))
    .map((entry) => entry.if);
  if (!conditions.length) return null;

  const condition: Condition = conditions.length === 1 ? conditions[0]! : { any: conditions };
  const plan = toPrisma(condition, { map: prismaMap, model: model as ModelName });
  const closeWhere = await executePrismaPlan(plan, db as unknown as Record<string, object>);
  return andWhere([baseWhere, closeWhere]);
};

// One close per row, each through the lifecycle (audited and evented), with the row's own category.
export const closeChildren = async (
  model: string,
  where: Record<string, unknown>,
  rule: CloseOnParentDeleteRule,
) => {
  const closeWhere = await fetchCloseOnParentDeleteWhere(model, rule, where);
  if (!closeWhere) return;
  const rows = (await db.delegate(model).findMany({ where: closeWhere })) as Record<
    string,
    unknown
  >[];
  for (const row of rows) {
    const data = categorize(rule.categorization, row) as Record<string, unknown> | null;
    if (!data) continue;
    if (rule.close) {
      await rule.close(row, data);
    } else {
      await db.delegate(model).update({ where: { id: row.id }, data });
    }
  }
};
