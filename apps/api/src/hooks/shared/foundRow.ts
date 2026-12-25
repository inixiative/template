/**
 * @atlas
 * @kind utils
 * @partOf infrastructure:prisma
 * @uses primitive:errors
 */
import type { ModelName } from '@template/db';
import { makeError } from '#/lib/errors';

/** The row a write points at, out of the rows fetched for it. */
export const foundRow = <T>(
  model: ModelName,
  rowsById: Record<string, T>,
  id: string | null | undefined,
): T => {
  const row = id ? rowsById[id] : undefined;
  if (!row) throw makeError({ status: 422, message: `${model} ${id} not found` });
  return row;
};
