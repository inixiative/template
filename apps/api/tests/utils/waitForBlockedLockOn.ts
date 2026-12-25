import { db } from '@template/db';
import { waitFor } from '@template/shared/test/waitFor';

// why: sees only a wait on a findForUpdate row lock, proof that a fixed delay cannot give
export const waitForBlockedLockOn = (table: string): Promise<void> => {
  const pattern = `%"${table}"%FOR NO KEY UPDATE%`;
  return waitFor(async () => {
    const rows = await db.$queryRaw<{ n: bigint | number }[]>`
      SELECT COUNT(*) AS n FROM pg_stat_activity
      WHERE pid <> pg_backend_pid() AND wait_event_type = 'Lock' AND query ILIKE ${pattern}`;
    return Number(rows[0]?.n ?? 0) > 0;
  }, 10_000);
};
