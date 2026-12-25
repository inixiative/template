import { afterEach, describe, expect, it } from 'bun:test';
import type { LensNarrowing } from '@inixiative/json-rules';
import { db } from '@template/db';
import { lensFor } from '@template/db/lens';
import {
  cleanupTouchedTables,
  createContact,
  createSession,
  createToken,
  createUser,
} from '@template/db/test';
import { applyFilterLensWheresToPrismaWhere } from '#/lib/prisma/applyFilterLensWheresToPrismaWhere';

const ACTIVE_TOKENS: LensNarrowing = {
  parent: lensFor('User'),
  root: {
    picks: ['name'],
    relations: {
      tokens: { picks: ['name'], where: { field: 'isActive', operator: 'equals', value: true } },
    },
  },
};

describe('applyFilterLensWheresToPrismaWhere — relation-node wheres', () => {
  it('folds a relation-node where into every traversal of that relation', async () => {
    expect(
      await applyFilterLensWheresToPrismaWhere(ACTIVE_TOKENS, { tokens: { some: { name: 'x' } } }),
    ).toEqual({
      tokens: { some: { name: 'x', isActive: { equals: true } } },
    });
  });

  it('a relation the query never traverses contributes nothing', async () => {
    expect(await applyFilterLensWheresToPrismaWhere(ACTIVE_TOKENS, { name: 'x' })).toEqual({
      name: 'x',
    });
  });

  it('composes into `every` by implication', async () => {
    expect(
      await applyFilterLensWheresToPrismaWhere(ACTIVE_TOKENS, { tokens: { every: { name: 'x' } } }),
    ).toEqual({
      tokens: { every: { OR: [{ NOT: { isActive: { equals: true } } }, { name: 'x' }] } },
    });
  });

  it('bare `isNot` gets the node where as a fail-closed `is` sibling', async () => {
    expect(
      await applyFilterLensWheresToPrismaWhere(ACTIVE_TOKENS, { tokens: { isNot: { name: 'x' } } }),
    ).toEqual({
      tokens: { isNot: { name: 'x' }, is: { isActive: { equals: true } } },
    });
  });

  it('a lens with no wheres returns the where untouched', async () => {
    const bare: LensNarrowing = { parent: lensFor('User'), root: { picks: ['name'] } };
    const where = { tokens: { some: { name: 'x' } } };
    expect(await applyFilterLensWheresToPrismaWhere(bare, where)).toBe(where);
  });

  it('a nested relation where applies at its own depth', async () => {
    const nested: LensNarrowing = {
      parent: lensFor('Organization'),
      root: {
        picks: ['name'],
        relations: {
          spaces: {
            picks: ['name'],
            relations: {
              tokens: {
                picks: ['name'],
                where: { field: 'isActive', operator: 'equals', value: true },
              },
            },
          },
        },
      },
    };
    expect(
      await applyFilterLensWheresToPrismaWhere(nested, {
        spaces: { some: { tokens: { some: { name: 'x' } } } },
      }),
    ).toEqual({
      spaces: { some: { tokens: { some: { name: 'x', isActive: { equals: true } } } } },
    });
  });
});

describe('applyFilterLensWheresToPrismaWhere — root wheres (path "")', () => {
  const role = { platformRole: { equals: 'superadmin' } };
  const verified = { emailVerified: { equals: true } };

  it('applies the route layer root.where to every row', async () => {
    const lens: LensNarrowing = {
      parent: lensFor('User'),
      root: {
        picks: [],
        where: { field: 'platformRole', operator: 'equals', value: 'superadmin' },
      },
    };
    expect(await applyFilterLensWheresToPrismaWhere(lens, {})).toEqual(role);
  });

  it('composes every layer of a narrowing chain, ANDed', async () => {
    const lens: LensNarrowing = {
      parent: {
        parent: lensFor('User'),
        root: {
          picks: ['emailVerified'],
          where: { field: 'platformRole', operator: 'equals', value: 'superadmin' },
        },
      },
      root: { where: { field: 'emailVerified', operator: 'equals', value: true } },
    };
    const result = (await applyFilterLensWheresToPrismaWhere(lens, { name: 'x' })) as {
      AND: unknown[];
    };
    expect(result.AND).toHaveLength(3);
    expect(result.AND).toEqual(expect.arrayContaining([{ name: 'x' }, role, verified]));
  });

  it('applies mapDefaults wheres anchored to the root model', async () => {
    const lens: LensNarrowing = {
      parent: lensFor('User'),
      root: { picks: [] },
      mapDefaults: {
        prisma: { models: { User: { where: { field: 'name', operator: 'equals', value: 'x' } } } },
      },
    };
    expect(await applyFilterLensWheresToPrismaWhere(lens, {})).toEqual({ name: { equals: 'x' } });
  });

  it('a root deletedAt where passes through as declared (tri-state style)', async () => {
    const lens: LensNarrowing = {
      parent: lensFor('User'),
      root: { picks: [], where: { field: 'deletedAt', operator: 'notEquals', value: null } },
    };
    expect(await applyFilterLensWheresToPrismaWhere(lens, {})).toEqual({
      deletedAt: { not: null },
    });
  });

  it('resolves single-step { __field } sentinels via executePrismaPlan', async () => {
    const lens: LensNarrowing = {
      parent: lensFor('Contact'),
      root: {
        picks: ['label', 'valueKey'],
        where: { field: 'label', operator: 'equals', path: 'valueKey' },
      },
    };
    const where = await applyFilterLensWheresToPrismaWhere(lens, {});
    expect(JSON.stringify(where)).not.toContain('__field');
    expect(where).toEqual({
      OR: [
        { label: { equals: db.contact.fields.valueKey } },
        { AND: [{ label: { equals: null } }, { valueKey: { equals: null } }] },
      ],
    });
  });
});

describe('applyFilterLensWheresToPrismaWhere — query-plan execution (count operators)', () => {
  afterEach(async () => {
    await cleanupTouchedTables(db);
  });

  it('executes the groupBy plan and returns a runnable where scoping rows by relation count', async () => {
    const { entity: qualified } = await createUser();
    const { entity: unqualified } = await createUser();
    await createToken({ ownerModel: 'User', isActive: true }, { user: qualified });
    await createToken({ ownerModel: 'User', isActive: true }, { user: qualified });
    await createToken({ ownerModel: 'User', isActive: false }, { user: unqualified });

    const lens: LensNarrowing = {
      parent: lensFor('User'),
      root: {
        picks: ['name'],
        where: {
          field: 'tokens',
          arrayOperator: 'atLeast',
          count: 2,
          condition: { field: 'isActive', operator: 'equals', value: true },
        },
      },
    };

    const where = await applyFilterLensWheresToPrismaWhere(lens, {});
    const rows = await db.user.findMany({
      where: { AND: [{ id: { in: [qualified.id, unqualified.id] } }, where] },
    });
    expect(rows.map((r) => r.id)).toEqual([qualified.id]);
  });

  it('counts only not-deleted related rows — a soft-deleted child does not satisfy the count', async () => {
    const { entity: onlyTombstoned } = await createUser();
    const { entity: hasNotDeleted } = await createUser();
    await createContact({ ownerModel: 'User' }, { user: onlyTombstoned });
    await db.contact.updateManyAndReturn({
      where: { userId: onlyTombstoned.id },
      data: { deletedAt: new Date() },
    });
    await createContact({ ownerModel: 'User' }, { user: hasNotDeleted });

    const lens: LensNarrowing = {
      parent: lensFor('User'),
      root: {
        picks: ['name'],
        where: { field: 'contacts', arrayOperator: 'atLeast', count: 1, condition: { all: [] } },
      },
    };

    const where = await applyFilterLensWheresToPrismaWhere(lens, {});
    const rows = await db.user.findMany({
      where: { AND: [{ id: { in: [onlyTombstoned.id, hasNotDeleted.id] } }, where] },
    });
    expect(rows.map((r) => r.id)).toEqual([hasNotDeleted.id]);
  });

  it('leaves the count plan unscoped when the related model has no deletedAt column', async () => {
    const { context } = await createSession();
    const userId = context.user!.id;

    const lens: LensNarrowing = {
      parent: lensFor('User'),
      root: {
        picks: ['name'],
        where: { field: 'sessions', arrayOperator: 'atLeast', count: 1, condition: { all: [] } },
      },
    };

    const where = await applyFilterLensWheresToPrismaWhere(lens, {});
    const rows = await db.user.findMany({
      where: { AND: [{ id: { in: [userId] } }, where] },
    });
    expect(rows.map((r) => r.id)).toEqual([userId]);
  });
});

describe('applyFilterLensWheresToPrismaWhere — open groups and bridges', () => {
  it('an open group ({ all: [] }) compiles to an empty where and contributes nothing', async () => {
    const lens: LensNarrowing = {
      parent: lensFor('User'),
      root: { picks: ['name'], where: { all: [] } },
    };
    const where = { name: 'x' };
    expect(await applyFilterLensWheresToPrismaWhere(lens, where)).toBe(where);
  });
});
