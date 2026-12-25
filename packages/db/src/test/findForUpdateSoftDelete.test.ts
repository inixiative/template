import { afterEach, describe, expect, it } from 'bun:test';
import { db } from '@template/db';
import type { IntegrationResource } from '@template/db/generated/client/client';
import {
  createIntegration,
  createIntegrationResource,
  createUser,
} from '@template/db/test/factories';
import { cleanupTouchedTables } from '@template/db/test/testTracker';

const createResource = async () => {
  const { entity: user } = await createUser();
  const { entity: integration } = await createIntegration({ ownerModel: 'User', userId: user.id });
  return createIntegrationResource({}, { integration });
};

const lockResource = (id: string) =>
  db.txn(() => db.findForUpdate<IntegrationResource>('IntegrationResource', { id }));

describe('db.findForUpdate on a soft-delete model', () => {
  afterEach(async () => {
    await cleanupTouchedTables(db);
  });

  it('locks and returns not-deleted rows only', async () => {
    const { entity: notDeleted } = await createResource();
    const { entity: removed } = await createResource();
    await db.integrationResource.update({
      where: { id: removed.id },
      data: { deletedAt: new Date() },
    });

    expect((await lockResource(notDeleted.id)).map((row) => row.id)).toEqual([notDeleted.id]);
    expect(await lockResource(removed.id)).toEqual([]);
  });

  it('requires withDeleted even when the lock predicate names the deletion timestamp', async () => {
    const { entity: removed } = await createResource();
    const { deletedAt } = await db.integrationResource.update({
      where: { id: removed.id },
      data: { deletedAt: new Date() },
    });

    expect(await db.withDeleted(() => lockResource(removed.id))).toHaveLength(1);
    const lockDeleted = () =>
      db.txn(() =>
        db.findForUpdate<IntegrationResource>('IntegrationResource', { id: removed.id, deletedAt }),
      );
    expect(await lockDeleted()).toEqual([]);
    expect(await db.withDeleted(lockDeleted)).toHaveLength(1);
  });

  it('rejects an undefined lock predicate instead of broadening the lock', async () => {
    await expect(db.txn(() => db.findForUpdate('User', { deletedAt: undefined }))).rejects.toThrow(
      'undefined predicate',
    );
  });

  it('only an upsert inside withDeleted can revive a removed key', async () => {
    const { entity: removed } = await createResource();
    await db.integrationResource.update({
      where: { id: removed.id },
      data: { deletedAt: new Date() },
    });
    const key = {
      integrationId: removed.integrationId,
      kind: removed.kind,
      externalId: removed.externalId,
    };

    const upsert = () =>
      db.integrationResource.upsert({
        where: { integrationId_kind_externalId: key, deletedAt: { not: null } },
        create: { ...key, name: 'Again', metadata: {} },
        update: { deletedAt: null },
      });
    await expect(upsert()).rejects.toMatchObject({ code: 'P2002' });
    expect(await db.withDeleted(upsert)).toMatchObject({ id: removed.id, deletedAt: null });
  });

  it('waits on a revive in flight on the key and returns the revived row', async () => {
    const { entity: removed } = await createResource();
    await db.integrationResource.update({
      where: { id: removed.id },
      data: { deletedAt: new Date() },
    });
    let reviving!: () => void;
    const revived = new Promise<void>((resolve) => {
      reviving = resolve;
    });

    const [, found] = await Promise.all([
      db.txn(async () => {
        await db.withDeleted(() =>
          db.integrationResource.update({ where: { id: removed.id }, data: { deletedAt: null } }),
        );
        reviving();
        await new Promise((resolve) => setTimeout(resolve, 200));
      }),
      revived.then(() => lockResource(removed.id)),
    ]);

    expect(found.map((row) => row.id)).toEqual([removed.id]);
  });

  it('reads a deletedAt: null predicate as IS NULL', async () => {
    const { entity: notDeleted } = await createResource();
    expect(
      await db.txn(() =>
        db.findForUpdate<IntegrationResource>('IntegrationResource', {
          id: notDeleted.id,
          deletedAt: null,
        }),
      ),
    ).toHaveLength(1);
  });
});
