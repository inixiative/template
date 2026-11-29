/**
 * @atlas
 * @kind utils
 * @partOf infrastructure:prisma
 * @uses none
 */
import type { Prisma } from '@template/db/generated/client/client';

// After-write lifecycle hooks inspect the returned row to detect changes, derive cache keys, and
// enforce invariants; passing select/omit strips columns they depend on. Shape the result after
// the write instead.
export const assertWritesReturnFullRows = (model: Prisma.ModelName, args: unknown): void => {
  const { select, omit } = (args ?? {}) as { select?: unknown; omit?: unknown };
  if (select !== undefined || omit !== undefined) {
    throw new Error(`${model} writes return full rows, so a write may not pass select or omit`);
  }
};
