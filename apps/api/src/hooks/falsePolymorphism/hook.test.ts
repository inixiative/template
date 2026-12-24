import { afterEach, describe, expect, it } from 'bun:test';
import { db } from '@template/db';
import {
  cleanupTouchedTables,
  createOrganization,
  createUser,
  nextFactorySequenceNumber,
} from '@template/db/test';

// Polymorphism validation is now handled via rules (auto-injected from FalsePolymorphismRegistry)

afterEach(async () => {
  await cleanupTouchedTables(db);
});

describe('falsePolymorphism hook', () => {
  it('fail: createManyAndReturn with invalid item', async () => {
    const { entity: user } = await createUser();
    const { entity: org } = await createOrganization();
    const seq1 = nextFactorySequenceNumber();
    const seq2 = nextFactorySequenceNumber();

    const promise = async () =>
      db.token.createManyAndReturn({
        data: [
          {
            name: 'valid',
            keyHash: `h${seq1}`,
            keyPrefix: `p${seq1}`,
            ownerModel: 'User',
            role: 'member',
            userId: user.id,
          },
          {
            name: 'invalid',
            keyHash: `h${seq2}`,
            keyPrefix: `p${seq2}`,
            ownerModel: 'User',
            role: 'member',
            userId: user.id,
            organizationId: org.id,
          },
        ],
      });

    await expect(promise).toThrow('Invalid ownerModel value on Token');
  });

  describe('create path polymorphism validation', () => {
    it('pass: upsert create path with valid polymorphism', async () => {
      const { entity: user } = await createUser();
      const seq = nextFactorySequenceNumber();

      const result = await db.token.upsert({
        where: { id: 'nonexistent' },
        create: {
          name: 'upsert-create',
          keyHash: `h${seq}`,
          keyPrefix: `p${seq}`,
          ownerModel: 'User',
          role: 'member',
          userId: user.id,
        },
        update: { name: 'wont-use' },
      });

      expect(result.ownerModel).toBe('User');
    });

    it('fail: upsert create path with invalid polymorphism', async () => {
      const { entity: user } = await createUser();
      const { entity: org } = await createOrganization();
      const seq = nextFactorySequenceNumber();

      const promise = async () =>
        db.token.upsert({
          where: { id: 'nonexistent' },
          create: {
            name: 'upsert-create',
            keyHash: `h${seq}`,
            keyPrefix: `p${seq}`,
            ownerModel: 'User',
            role: 'member',
            userId: user.id,
            organizationId: org.id, // Invalid - User owner can't have orgId
          },
          update: { name: 'wont-use' },
        });

      await expect(promise).toThrow('Invalid ownerModel value on Token');
    });
  });
});
