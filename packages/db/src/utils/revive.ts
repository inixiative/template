/**
 * @atlas
 * @kind service
 * @partOf infrastructure:prisma
 * @uses none
 */
import { andWhere } from '@inixiative/json-rules';
import { db } from '@template/db/client';
import type { Prisma } from '@template/db/generated/client/client';

// biome-ignore lint/suspicious/noExplicitAny: Prisma delegate constraints require any for structural compatibility
type HasUpdateManyAndReturn = { updateManyAndReturn: (args: any) => Promise<any> };

// Restore tombstoned rows through the mutation lifecycle, so the cascade hook
// revives the subtree that died with them (matched by tombstone timestamp).
export const revive = <T extends HasUpdateManyAndReturn>(
  delegate: T,
  where: Prisma.Args<T, 'updateManyAndReturn'> extends { where?: infer W } ? W : never,
): Promise<Prisma.Result<T, { data: { deletedAt: null } }, 'updateManyAndReturn'>> =>
  // Open the transaction in the caller's scope so only the restore sees deleted rows.
  db.txn(() =>
    db.withDeleted(() =>
      delegate.updateManyAndReturn({
        where: andWhere([where as Record<string, unknown>, { deletedAt: { not: null } }]),
        data: { deletedAt: null },
      }),
    ),
  );
