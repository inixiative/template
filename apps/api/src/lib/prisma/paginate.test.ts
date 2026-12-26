import { describe, expect, it } from 'bun:test';
import { z } from '@hono/zod-openapi';
import { type LensNarrowing, matchNothing } from '@inixiative/json-rules';
import type { AnyDelegate } from '@template/db';
import { lensFor } from '@template/db/lens';
import { AppError } from '#/lib/errors';
import { cursorPaginate } from '#/lib/prisma/cursorPaginate';
import { paginate } from '#/lib/prisma/paginate';
import { readRoute } from '#/lib/routeTemplates';
import { Modules } from '#/modules/modules';

type Captured = { findManyArgs?: Record<string, unknown> };

const capturingDelegate = (captured: Captured): AnyDelegate =>
  ({
    findMany: async (args: Record<string, unknown>) => {
      captured.findManyArgs = args;
      return [];
    },
    count: async () => 0,
  }) as unknown as AnyDelegate;

const paginateContext = (
  filterLens: LensNarrowing,
  query: Record<string, unknown> = {},
  searchQuery = '',
) => {
  const vars: Record<string, unknown> = {
    filterLens,
    permix: { isSuperadmin: () => false },
  };
  return {
    get: (key: string) => vars[key],
    req: { url: `http://localhost/test${searchQuery}`, valid: () => query },
  } as unknown as Parameters<typeof paginate>[0];
};

describe('paginate — lens bindings', () => {
  it('resolves `{ bind }` tokens into the lens before building the where', async () => {
    const captured: Captured = {};
    const lens: LensNarrowing = {
      parent: lensFor('User'),
      root: { picks: [], where: { field: 'name', operator: 'equals', bind: 'who' } },
    };

    await paginate(paginateContext(lens), capturingDelegate(captured), {
      bindings: { who: 'aron' },
    });

    expect(captured.findManyArgs?.where).toEqual({ name: { equals: 'aron' } });
  });

  it('throws 500 when the lens requires a binding that was not provided', async () => {
    const lens: LensNarrowing = {
      parent: lensFor('User'),
      root: { picks: [], where: { field: 'name', operator: 'equals', bind: 'who' } },
    };

    expect(paginate(paginateContext(lens), capturingDelegate({}))).rejects.toThrow(
      /lens requires bindings not provided: who/,
    );
  });

  it('passes a bind-free lens through untouched, no bindings needed', async () => {
    const captured: Captured = {};
    const lens: LensNarrowing = { parent: lensFor('User'), root: { picks: ['name'] } };

    const result = await paginate(paginateContext(lens), capturingDelegate(captured));

    expect(captured.findManyArgs?.where).toEqual({});
    expect(result.pagination).toEqual({ page: 1, pageSize: 20, total: 0, totalPages: 0 });
  });
});

type Row = { id: string };

// A delegate that honours the keyset: it reads the `id > cursor` seek out of the composed where
// and returns rows strictly after it, so a walk observes real page boundaries.
const keysetSeekDelegate = (rows: Row[]): AnyDelegate =>
  ({
    findMany: async (args: Record<string, unknown>) => {
      type Seek = { OR?: { id?: { gt?: string } }[] };
      const where = args.where as Seek & { AND?: [unknown, Seek] };
      const keyset = (where.OR ?? where.AND?.[1]?.OR)?.[0]?.id?.gt;
      const after = keyset ? rows.filter((row) => row.id > keyset) : rows;
      return after.slice(0, args.take as number);
    },
    count: async () => rows.length,
  }) as unknown as AnyDelegate;

const cursorContext = (filterLens: LensNarrowing, query: Record<string, unknown>) =>
  paginateContext(filterLens, query) as unknown as Parameters<typeof cursorPaginate>[0];

describe('cursorPaginate — filter binding', () => {
  const userLens: LensNarrowing = { parent: lensFor('User'), root: { picks: ['name'] } };
  const rows: Row[] = ['u-1', 'u-2', 'u-3', 'u-4', 'u-5'].map((id) => ({ id }));

  it('a where that matches nothing still matches nothing on page two', async () => {
    const first = await cursorPaginate<AnyDelegate, Row>(
      cursorContext(userLens, { pageSize: 2 }),
      keysetSeekDelegate(rows),
      { where: matchNothing() },
    );
    const captured: Captured = {};
    await cursorPaginate(
      cursorContext(userLens, { pageSize: 2, cursor: first.pagination.nextCursor }),
      capturingDelegate(captured),
      { where: matchNothing() },
    );
    expect(captured.findManyArgs?.where).toEqual(matchNothing());
  });

  // why: the cursor is only meaningful inside the sequence it was minted from. Replaying it
  // why: under a different filter seeks into a different sequence and silently skips rows.
  it('rejects a cursor minted under a different filter with a 400', async () => {
    const first = await cursorPaginate<AnyDelegate, Row>(
      cursorContext(userLens, { pageSize: 2 }),
      keysetSeekDelegate(rows),
      {
        where: { name: 'aron' },
      },
    );

    const replay = cursorPaginate(
      cursorContext(userLens, { pageSize: 2, cursor: first.pagination.nextCursor }),
      keysetSeekDelegate(rows),
      { where: { name: 'sam' } },
    );
    await expect(replay).rejects.toThrow(AppError);
    await expect(replay).rejects.toThrow('Pagination cursor does not match the requested filter');
  });

  it('a search term is part of the filter the cursor is bound to', async () => {
    const first = await cursorPaginate(
      cursorContext(userLens, { pageSize: 2, search: 'acme' }),
      keysetSeekDelegate(rows),
    );

    await expect(
      cursorPaginate(
        cursorContext(userLens, { pageSize: 2, cursor: first.pagination.nextCursor }),
        keysetSeekDelegate(rows),
      ),
    ).rejects.toThrow('Pagination cursor does not match the requested filter');
  });
});

describe('paginate — fuzzy search', () => {
  const lens: LensNarrowing = {
    parent: lensFor('User'),
    root: { picks: ['name', 'email'] },
  };

  it('keeps cursorPaginate filterHash deterministic across pages with a fuzzy filter', async () => {
    const rows: Row[] = ['u-1', 'u-2', 'u-3', 'u-4', 'u-5'].map((id) => ({ id }));
    const first = await cursorPaginate<AnyDelegate, Row>(
      paginateContext(
        lens,
        { pageSize: 2 },
        '?searchFields[name][fuzzy]=Alxander',
      ) as unknown as Parameters<typeof cursorPaginate>[0],
      keysetSeekDelegate(rows),
    );
    expect(first.data).toEqual([{ id: 'u-1' }, { id: 'u-2' }]);
    expect(first.pagination.hasMore).toBe(true);
    expect(first.pagination.nextCursor).toBeTruthy();

    const second = await cursorPaginate<AnyDelegate, Row>(
      paginateContext(
        lens,
        { pageSize: 2, cursor: first.pagination.nextCursor },
        '?searchFields[name][fuzzy]=Alxander',
      ) as unknown as Parameters<typeof cursorPaginate>[0],
      keysetSeekDelegate(rows),
    );
    expect(second.data).toEqual([{ id: 'u-3' }, { id: 'u-4' }]);

    await expect(
      cursorPaginate<AnyDelegate, Row>(
        paginateContext(
          lens,
          { pageSize: 2, cursor: first.pagination.nextCursor },
          '?searchFields[name][fuzzy]=Different',
        ) as unknown as Parameters<typeof cursorPaginate>[0],
        keysetSeekDelegate(rows),
      ),
    ).rejects.toThrow('Pagination cursor does not match the requested filter');
  });
});

describe('cursorPaginate — client orderBy and defaultOrderBy', () => {
  const userLens: LensNarrowing = {
    parent: lensFor('User'),
    root: { picks: ['email', 'name', 'createdAt'] },
  };
  type UserRow = { id: string; email: string; createdAt: Date };
  const sampleRows: UserRow[] = [
    { id: 'u-1', email: 'a@example.test', createdAt: new Date('2026-01-01T00:00:00Z') },
    { id: 'u-2', email: 'b@example.test', createdAt: new Date('2026-01-02T00:00:00Z') },
    { id: 'u-3', email: 'c@example.test', createdAt: new Date('2026-01-03T00:00:00Z') },
  ];

  it('honours client orderBy, appends primary key tiebreaker, and rejects cursors from a different sort', async () => {
    const captured: Captured = {};
    const first = await cursorPaginate<AnyDelegate, UserRow>(
      cursorContext(userLens, { pageSize: 2, orderBy: ['email:desc'] }),
      {
        findMany: async (args: Record<string, unknown>) => {
          captured.findManyArgs = args;
          return [...sampleRows].reverse();
        },
        count: async () => sampleRows.length,
      } as unknown as AnyDelegate,
    );

    expect(captured.findManyArgs?.orderBy).toEqual([{ email: 'desc' }, { id: 'asc' }]);
    expect(first.pagination.hasMore).toBe(true);
    expect(first.pagination.nextCursor).toBeTruthy();

    await expect(
      cursorPaginate<AnyDelegate, UserRow>(
        cursorContext(userLens, {
          pageSize: 2,
          cursor: first.pagination.nextCursor,
          orderBy: ['email:asc'],
        }),
        capturingDelegate({}),
      ),
    ).rejects.toThrow('Pagination cursor does not match the requested sort order');
  });

  it('uses defaultOrderBy when client sends no orderBy, and lets client orderBy replace it', async () => {
    const capturedDefault: Captured = {};
    await cursorPaginate<AnyDelegate, UserRow>(
      cursorContext(userLens, { pageSize: 2 }),
      capturingDelegate(capturedDefault),
      { defaultOrderBy: { createdAt: 'desc' } },
    );
    expect(capturedDefault.findManyArgs?.orderBy).toEqual([{ createdAt: 'desc' }, { id: 'asc' }]);

    const capturedClient: Captured = {};
    await cursorPaginate<AnyDelegate, UserRow>(
      cursorContext(userLens, { pageSize: 2, orderBy: ['email:asc'] }),
      capturingDelegate(capturedClient),
      { defaultOrderBy: { createdAt: 'desc' } },
    );
    expect(capturedClient.findManyArgs?.orderBy).toEqual([{ email: 'asc' }, { id: 'asc' }]);
  });

  it('rejects nullable, nested, enum, boolean, or lens-hidden client orderBy fields with 400', async () => {
    await expect(
      cursorPaginate(
        cursorContext(userLens, { pageSize: 2, orderBy: ['name:asc'] }),
        capturingDelegate({}),
      ),
    ).rejects.toThrow('Cannot cursor-sort by "name"');

    await expect(
      cursorPaginate(
        cursorContext(userLens, { pageSize: 2, orderBy: ['accounts.accountId:asc'] }),
        capturingDelegate({}),
      ),
    ).rejects.toThrow('Cannot cursor-sort by "accounts.accountId"');

    await expect(
      cursorPaginate(
        cursorContext(userLens, { pageSize: 2, orderBy: ['emailVerified:asc'] }),
        capturingDelegate({}),
      ),
    ).rejects.toThrow('Cannot cursor-sort by "emailVerified"');

    await expect(
      cursorPaginate(
        cursorContext(userLens, { pageSize: 2, orderBy: ['platformRole:asc'] }),
        capturingDelegate({}),
      ),
    ).rejects.toThrow('Cannot cursor-sort by "platformRole"');

    await expect(
      cursorPaginate(
        cursorContext(userLens, { pageSize: 2, orderBy: ['updatedAt:asc'] }),
        capturingDelegate({}),
      ),
    ).rejects.toThrow('Field "updatedAt" is not sortable on this endpoint');
  });

  it('rejects sensitive columns even for superadmin and rejects columns excluded by omit/select', async () => {
    const tokenLens: LensNarrowing = { parent: lensFor('Token'), root: { picks: ['name'] } };
    const superadminVars: Record<string, unknown> = {
      filterLens: tokenLens,
      permix: { isSuperadmin: () => true },
    };
    const superadminContext = (query: Record<string, unknown>) =>
      ({
        get: (key: string) => superadminVars[key],
        req: { url: 'http://localhost/test', valid: () => query },
      }) as unknown as Parameters<typeof cursorPaginate>[0];

    await expect(
      cursorPaginate(
        superadminContext({ pageSize: 2, orderBy: ['keyHash:asc'] }),
        capturingDelegate({}),
      ),
    ).rejects.toThrow('Field "keyHash" is not sortable on this endpoint');

    await expect(
      cursorPaginate(
        cursorContext(userLens, { pageSize: 2, orderBy: ['email:asc'] }),
        capturingDelegate({}),
        { omit: { email: true } as never },
      ),
    ).rejects.toThrow('Cannot cursor-sort by "email": column is not selected in this query');
  });

  it('omits orderBy from the route query schema when a cursor lens has no cursor-orderable fields', () => {
    const route = readRoute({
      model: Modules.user,
      many: true,
      paginate: 'cursor',
      skipId: true,
      admin: true,
      filterLens: { parent: lensFor('User'), root: { picks: ['name', 'emailVerified'] } },
      responseSchema: z.object({ id: z.string() }),
    });
    const parsed = route.request.query.safeParse({ orderBy: 'keyHash:asc' });
    expect(parsed.success).toBe(true);
    if (parsed.success) expect(parsed.data).not.toHaveProperty('orderBy');
  });
});
