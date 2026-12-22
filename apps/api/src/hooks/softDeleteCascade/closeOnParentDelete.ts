/**
 * @atlas
 * @kind registry
 * @partOf infrastructure:prisma
 * @uses infrastructure:prisma, feature:inquiry
 */
import { type Categorization, categorize, Operator } from '@inixiative/json-rules';
import { db } from '@template/db';
import { cancelInquiry } from '#/modules/inquiry/services/cancelInquiry';
import { inquiryCancellation } from '#/modules/inquiry/services/inquiryCancellation';
import type { Inquiry } from '#/modules/inquiry/services/types';
import { inquiryTerminalStatuses } from '#/modules/inquiry/validations/validateInquiryStatus';

export type CloseOnParentDeleteRule = {
  categorization: Categorization;
  close?: (row: Record<string, unknown>, data: Record<string, unknown>) => Promise<unknown>;
};

export type RowToClose = {
  row: Record<string, unknown>;
  data: Record<string, unknown>;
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

export const fetchRowsToClose = async (
  model: string,
  where: Record<string, unknown>,
  rule: CloseOnParentDeleteRule,
): Promise<RowToClose[]> => {
  const rows = (await db.delegate(model).findMany({ where })) as Record<string, unknown>[];
  return rows.flatMap((row) => {
    const data = categorize(rule.categorization, row) as Record<string, unknown> | null;
    return data ? [{ row, data }] : [];
  });
};

// One close per row, each through the lifecycle (audited and evented), with the row's own category.
export const closeChildren = async (
  model: string,
  where: Record<string, unknown>,
  rule: CloseOnParentDeleteRule,
) => {
  for (const { row, data } of await fetchRowsToClose(model, where, rule)) {
    if (rule.close) {
      await rule.close(row, data);
    } else {
      await db.delegate(model).update({ where: { id: row.id }, data });
    }
  }
};
