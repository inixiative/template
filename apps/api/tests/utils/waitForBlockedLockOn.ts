import { db } from '@template/db';
import { waitFor } from '@template/shared/test/waitFor';

// Observed in pg_stat_activity, so the contender has provably reached the lock; a fixed delay would
// only guess at that and make a race test flaky in both directions.
export const waitForBlockedLockOn = (table: string): Promise<void> => {
  const pattern = `%"${table}"%FOR NO KEY UPDATE%`;
  return waitFor(async () => {
    const rows = await db.$queryRaw<{ n: bigint | number }[]>`
      SELECT COUNT(*) AS n FROM pg_stat_activity
      WHERE pid <> pg_backend_pid() AND wait_event_type = 'Lock' AND query ILIKE ${pattern}`;
    return Number(rows[0]?.n ?? 0) > 0;
  }, 10_000);
};
