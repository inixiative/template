import { beforeEach, describe, expect, it } from 'bun:test';
import {
  clearHookRegistry,
  DbAction,
  db,
  dbAcceptingCreateManyAndUpdateMany,
  HookTiming,
  registerDbHook,
} from '@template/db';
import { createUser } from '@template/db/test';

const uniqueEmail = (label: string) => `${label}-${Bun.randomUUIDv7()}@example.com`;

describe('dbAcceptingCreateManyAndUpdateMany', () => {
  beforeEach(() => {
    clearHookRegistry();
  });

  it('runs createMany as createManyAndReturn, so its hooks run, and returns the count', async () => {
    const hookedActions: string[] = [];
    registerDbHook(
      'test-createMany-as-createManyAndReturn',
      'User',
      HookTiming.after,
      [DbAction.createManyAndReturn],
      async ({ action }) => {
        hookedActions.push(action);
      },
    );

    const result = await dbAcceptingCreateManyAndUpdateMany.user.createMany({
      data: [{ email: uniqueEmail('accepting-cm-1') }, { email: uniqueEmail('accepting-cm-2') }],
    });

    expect(result).toEqual({ count: 2 });
    expect(hookedActions).toEqual([DbAction.createManyAndReturn]);
  });

  it('runs updateMany as updateManyAndReturn, so its hooks run, and returns the count', async () => {
    const { entity: user } = await createUser({ name: 'Before' });
    const hookedActions: string[] = [];
    registerDbHook(
      'test-updateMany-as-updateManyAndReturn',
      'User',
      HookTiming.after,
      [DbAction.updateManyAndReturn],
      async ({ action }) => {
        hookedActions.push(action);
      },
    );

    const result = await dbAcceptingCreateManyAndUpdateMany.user.updateMany({
      where: { id: user.id },
      data: { name: 'After' },
    });

    expect(result).toEqual({ count: 1 });
    expect(hookedActions).toEqual([DbAction.updateManyAndReturn]);
  });

  it('keeps createMany skipDuplicates and updateMany limit', async () => {
    const { entity: existing } = await createUser();

    const created = await dbAcceptingCreateManyAndUpdateMany.user.createMany({
      data: [{ email: existing.email }, { email: uniqueEmail('accepting-skip') }],
      skipDuplicates: true,
    });
    expect(created).toEqual({ count: 1 });

    const name = `accepting-limit-${Bun.randomUUIDv7()}`;
    await createUser({ name });
    await createUser({ name });
    const updated = await dbAcceptingCreateManyAndUpdateMany.user.updateMany({
      where: { name },
      data: { name: `${name}-done` },
      limit: 1,
    });
    expect(updated).toEqual({ count: 1 });
  });

  it('writes inside the open transaction, so a rollback undoes it', async () => {
    const { entity: user } = await createUser({ name: 'Before' });

    await expect(
      db.txn(async () => {
        await dbAcceptingCreateManyAndUpdateMany.user.updateMany({
          where: { id: user.id },
          data: { name: 'After' },
        });
        expect((await db.user.findUniqueOrThrow({ where: { id: user.id } })).name).toBe('After');
        throw new Error('roll back');
      }),
    ).rejects.toThrow('roll back');

    expect((await db.user.findUniqueOrThrow({ where: { id: user.id } })).name).toBe('Before');
  });

  it('passes every other operation and db method through unchanged', async () => {
    const { entity: user } = await createUser();

    const found = await dbAcceptingCreateManyAndUpdateMany.user.findUniqueOrThrow({
      where: { id: user.id },
    });
    expect(found.id).toBe(user.id);
    expect(dbAcceptingCreateManyAndUpdateMany.isInTxn()).toBe(false);
  });
});
