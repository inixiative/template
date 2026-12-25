import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { Operator } from '@inixiative/json-rules';
import { clearHookRegistry, db } from '@template/db';
import { cleanupTouchedTables, createUser, nextFactorySequenceNumber } from '@template/db/test';
import { registerHooks } from '#/hooks';
import { clearRulesCache, RulesRegistry, setRulesCache } from '#/hooks/rules/registry';

// The rules hook reads the registry's models when it registers, so it is registered again with User in it.
beforeEach(() => {
  RulesRegistry.User = true;
  clearHookRegistry();
  registerHooks();
});

afterEach(async () => {
  await cleanupTouchedTables(db);
  delete RulesRegistry.User;
});

afterEach(() => {
  clearRulesCache();
});

const nameRequired = {
  field: 'name',
  operator: Operator.notEmpty,
  value: true,
  error: 'name required',
};

describe('rules hook', () => {
  describe('create validation', () => {
    it('pass: valid data passes rule', async () => {
      setRulesCache('User', nameRequired);

      const seq = nextFactorySequenceNumber();
      const { entity: user } = await createUser({
        email: `test${seq}@example.com`,
        name: 'Test User',
      });

      expect(user.name).toBe('Test User');
    });

    it('fail: invalid data fails rule', async () => {
      setRulesCache('User', nameRequired);

      const seq = nextFactorySequenceNumber();
      const promise = async () => createUser({ email: `test${seq}@example.com`, name: '' });

      await expect(promise).toThrow('name required');
    });

    it('fail: createManyAndReturn with invalid item', async () => {
      setRulesCache('User', nameRequired);

      const seq1 = nextFactorySequenceNumber();
      const seq2 = nextFactorySequenceNumber();
      const promise = async () =>
        db.user.createManyAndReturn({
          data: [
            { email: `valid${seq1}@example.com`, name: 'Valid' },
            { email: `invalid${seq2}@example.com`, name: '' },
          ],
        });

      await expect(promise).toThrow('name required');
    });
  });

  describe('update validation with previous merging', () => {
    let userId: string;

    beforeEach(async () => {
      const { entity: user } = await createUser({
        name: 'Original',
        email: `merge${nextFactorySequenceNumber()}@example.com`,
      });
      userId = user.id;
    });

    it('pass: merged data passes rule', async () => {
      setRulesCache('User', nameRequired);

      const result = await db.user.update({
        where: { id: userId },
        data: { email: `updated${nextFactorySequenceNumber()}@example.com` },
      });

      expect(result.name).toBe('Original');
    });

    it('fail: merged data fails rule when update breaks invariant', async () => {
      setRulesCache('User', nameRequired);

      const promise = async () =>
        db.user.update({
          where: { id: userId },
          data: { name: '' },
        });

      await expect(promise).toThrow('name required');
    });
  });

  describe('upsert validation', () => {
    it('pass: upsert create path validated', async () => {
      setRulesCache('User', nameRequired);

      const seq = nextFactorySequenceNumber();
      const result = await db.user.upsert({
        where: { email: `upsert${seq}@example.com` },
        create: { email: `upsert${seq}@example.com`, name: 'New User' },
        update: { name: 'Updated' },
      });

      expect(result.name).toBe('New User');
    });

    it('fail: upsert create path invalid', async () => {
      setRulesCache('User', nameRequired);

      const seq = nextFactorySequenceNumber();
      const promise = async () =>
        db.user.upsert({
          where: { email: `upsert${seq}@example.com` },
          create: { email: `upsert${seq}@example.com`, name: '' },
          update: { name: 'Updated' },
        });

      await expect(promise).toThrow('name required');
    });

    it('pass: upsert update path merges with previous', async () => {
      const { entity: user } = await createUser({ name: 'Existing' });
      setRulesCache('User', nameRequired);

      const result = await db.user.upsert({
        where: { id: user.id },
        create: { email: user.email, name: 'Wont Use' },
        update: { emailVerified: true },
      });

      expect(result.name).toBe('Existing');
    });
  });

  describe('boolean rules', () => {
    it('false: always fails', async () => {
      setRulesCache('User', false);

      const seq = nextFactorySequenceNumber();
      const promise = async () => createUser({ email: `bool${seq}@example.com`, name: 'Test' });

      await expect(promise).toThrow();
    });
  });

  describe('updateManyAndReturn', () => {
    it('validates every returned record after the write, so a breaking update fails', async () => {
      const { entity: user1 } = await createUser({ name: 'User1' });
      const { entity: user2 } = await createUser({ name: 'User2' });

      setRulesCache('User', nameRequired);

      const results = await db.user.updateManyAndReturn({
        where: { id: { in: [user1.id, user2.id] } },
        data: { emailVerified: true },
      });
      expect(results.every((r) => r.emailVerified)).toBe(true);

      await expect(
        db.user.updateManyAndReturn({
          where: { id: { in: [user1.id, user2.id] } },
          data: { name: '' },
        }),
      ).rejects.toThrow('name required');
    });
  });
});
