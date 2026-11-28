import { beforeEach, describe, expect, it } from 'bun:test';
import {
  clearHookRegistry,
  DbAction,
  db,
  dbRunningBulkWritesAsAndReturn,
  HookTiming,
  registerDbHook,
} from '@template/db';

const uniqueEmail = (label: string) => `${label}-${Bun.randomUUIDv7()}@example.com`;

describe('dbRunningBulkWritesAsAndReturn', () => {
  beforeEach(() => {
    clearHookRegistry();
  });

  it('runs createMany as createManyAndReturn, fires its hooks and returns the count', async () => {
    let hookResult: unknown[] = [];
    registerDbHook(
      'test-bulk-createMany',
      'User',
      HookTiming.after,
      [DbAction.createManyAndReturn],
      async ({ result }) => {
        hookResult = result as unknown[];
      },
    );

    const result = await dbRunningBulkWritesAsAndReturn.user.createMany({
      data: [{ email: uniqueEmail('bulk-cm-1') }, { email: uniqueEmail('bulk-cm-2') }],
    });

    expect(result).toEqual({ count: 2 });
    expect(hookResult).toHaveLength(2);
  });

  it('runs updateMany as updateManyAndReturn, fires its hooks with previous[] and returns the count', async () => {
    const user = await db.user.create({ data: { email: uniqueEmail('bulk-um'), name: 'Before' } });
    let hookPrevious: { name: string | null }[] = [];
    let hookResult: { name: string | null }[] = [];
    registerDbHook(
      'test-bulk-updateMany',
      'User',
      HookTiming.after,
      [DbAction.updateManyAndReturn],
      async ({ previous, result }) => {
        hookPrevious = previous as never;
        hookResult = result as never;
      },
    );

    const result = await dbRunningBulkWritesAsAndReturn.user.updateMany({
      where: { id: user.id },
      data: { name: 'After' },
    });

    expect(result).toEqual({ count: 1 });
    expect(hookPrevious.map((row) => row.name)).toEqual(['Before']);
    expect(hookResult.map((row) => row.name)).toEqual(['After']);
  });

  it('keeps createMany skipDuplicates and updateMany limit', async () => {
    const existing = uniqueEmail('bulk-skip');
    await db.user.create({ data: { email: existing } });

    const created = await dbRunningBulkWritesAsAndReturn.user.createMany({
      data: [{ email: existing }, { email: uniqueEmail('bulk-skip-new') }],
      skipDuplicates: true,
    });
    expect(created).toEqual({ count: 1 });

    const name = `bulk-limit-${Bun.randomUUIDv7()}`;
    await db.user.createManyAndReturn({
      data: [
        { email: uniqueEmail('bulk-limit-1'), name },
        { email: uniqueEmail('bulk-limit-2'), name },
      ],
    });
    const updated = await dbRunningBulkWritesAsAndReturn.user.updateMany({
      where: { name },
      data: { name: `${name}-done` },
      limit: 1,
    });
    expect(updated).toEqual({ count: 1 });
  });

  it('writes inside the open transaction, so a rollback undoes the bulk write', async () => {
    const user = await db.user.create({ data: { email: uniqueEmail('bulk-txn'), name: 'Before' } });

    await expect(
      db.txn(async () => {
        await dbRunningBulkWritesAsAndReturn.user.updateMany({
          where: { id: user.id },
          data: { name: 'After' },
        });
        expect((await db.user.findUniqueOrThrow({ where: { id: user.id } })).name).toBe('After');
        throw new Error('roll back');
      }),
    ).rejects.toThrow('roll back');

    expect((await db.user.findUniqueOrThrow({ where: { id: user.id } })).name).toBe('Before');
  });

  it('passes every other operation through unchanged and leaves the plain db refusing bulk writes', async () => {
    const user = await db.user.create({ data: { email: uniqueEmail('bulk-pass') } });

    expect(
      (await dbRunningBulkWritesAsAndReturn.user.findUniqueOrThrow({ where: { id: user.id } })).id,
    ).toBe(user.id);
    expect(dbRunningBulkWritesAsAndReturn.isInTxn()).toBe(false);
    await expect(async () =>
      db.user.updateMany({ where: { id: user.id }, data: { name: 'x' } }),
    ).toThrow('updateMany is not supported');
  });
});
