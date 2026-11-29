/**
 * @atlas
 * @kind query
 * @partOf feature:integrations
 * @uses infrastructure:prisma
 */
import { db, type ModelName } from '@template/db';
import { orderBy } from 'lodash-es';

export const fetchOnePerOwnerRowForUpdate = async <T extends { deletedAt: Date | null }>(
  model: ModelName,
  where: Record<string, unknown>,
): Promise<T | undefined> => {
  const rows = await db.withDeleted(() => db.findForUpdate<T>(model, where, { upserting: true }));
  const [existing] = orderBy(rows, [(row) => row.deletedAt !== null, 'deletedAt'], ['asc', 'desc']);
  return existing;
};
