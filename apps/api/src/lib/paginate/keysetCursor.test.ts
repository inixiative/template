import { describe, expect, it } from 'bun:test';
import { AppError } from '#/lib/errors';
import {
  assertChainMatches,
  buildKeysetWhere,
  decodeCursor,
  encodeCursor,
  hydrateCursorValues,
  type SortKey,
} from '#/lib/paginate/keysetCursor';

const ID_ASC: SortKey[] = [['id', 'asc']];
const NAME_THEN_ID: SortKey[] = [
  ['name', 'desc'],
  ['id', 'asc'],
];
const FILTER = 'f0f0f0f0f0f0f0f0';
const encode = (payload: unknown) => Buffer.from(JSON.stringify(payload)).toString('base64url');

describe('encodeCursor / decodeCursor', () => {
  it('round-trips a single-key chain and its values', () => {
    const decoded = decodeCursor(encodeCursor(ID_ASC, ['abc-123'], FILTER));
    expect(decoded.k).toEqual([['id', 'asc']]);
    expect(decoded.p).toEqual(['abc-123']);
    expect(decoded.f).toBe(FILTER);
  });

  it('round-trips a multi-key chain', () => {
    const decoded = decodeCursor(encodeCursor(NAME_THEN_ID, ['active', 'z-9'], FILTER));
    expect(decoded.k).toEqual(NAME_THEN_ID);
    expect(decoded.p).toEqual(['active', 'z-9']);
  });

  it('serializes Date values as ISO strings', () => {
    const chain: SortKey[] = [
      ['updatedAt', 'desc'],
      ['id', 'asc'],
    ];
    const decoded = decodeCursor(
      encodeCursor(chain, [new Date('2026-07-22T10:00:00.000Z'), 'u-1'], FILTER),
    );
    expect(decoded.p).toEqual(['2026-07-22T10:00:00.000Z', 'u-1']);
  });

  it.each([
    ['a malformed token', 'not-valid-base64url!!!'],
    ['a v1 token, minted before the filter hash existed', encode({ v: 1, k: ID_ASC, p: ['x'] })],
    ['the wrong version', encode({ v: 99, k: ID_ASC, p: ['x'], f: FILTER })],
    ['a missing filter hash', encode({ v: 2, k: ID_ASC, p: ['x'] })],
    ['a filter hash that is not a string', encode({ v: 2, k: ID_ASC, p: ['x'], f: 7 })],
    ['fewer values than keys', encode({ v: 2, k: NAME_THEN_ID, p: ['active'], f: FILTER })],
    ['more values than keys', encode({ v: 2, k: ID_ASC, p: ['a', 'b'], f: FILTER })],
    ['a null value', encode({ v: 2, k: ID_ASC, p: [null], f: FILTER })],
    ['an object value', encode({ v: 2, k: ID_ASC, p: [{}], f: FILTER })],
    ['an array value', encode({ v: 2, k: ID_ASC, p: [[]], f: FILTER })],
    [
      'a duplicate key, whose seek would never advance',
      encode({ v: 2, k: [...ID_ASC, ...ID_ASC], p: ['a', 'b'], f: FILTER }),
    ],
  ])('rejects %s', (_, token) => {
    expect(() => decodeCursor(token)).toThrow(AppError);
  });
});

describe('hydrateCursorValues', () => {
  it('passes non-BigInt columns through untouched', () => {
    const chain: SortKey[] = [
      ['updatedAt', 'desc'],
      ['id', 'asc'],
    ];
    expect(hydrateCursorValues('User', chain, ['2026-07-22T10:00:00.000Z', 'u-1'])).toEqual([
      '2026-07-22T10:00:00.000Z',
      'u-1',
    ]);
  });
});

describe('assertChainMatches', () => {
  it('passes when the cursor chain equals the resolved chain', () => {
    expect(() => assertChainMatches([['id', 'asc']], ID_ASC)).not.toThrow();
  });

  it.each<[string, SortKey[]]>([
    ['key', [['createdAt', 'asc']]],
    ['direction', [['id', 'desc']]],
    ['chain length', [...ID_ASC, ['createdAt', 'desc']]],
  ])('throws when the %s differs', (_, chain) => {
    expect(() => assertChainMatches(chain, ID_ASC)).toThrow(AppError);
  });
});

describe('buildKeysetWhere', () => {
  it('builds a simple greater-than for a single ascending key', () => {
    expect(buildKeysetWhere(ID_ASC, ['abc'])).toEqual({ OR: [{ id: { gt: 'abc' } }] });
  });

  it('builds a less-than for a descending key', () => {
    expect(buildKeysetWhere([['createdAt', 'desc']], ['2026-01-01'])).toEqual({
      OR: [{ createdAt: { lt: '2026-01-01' } }],
    });
  });

  // why: Prisma has no row-value comparison, so each clause pins every prior key to equality and
  // why: compares only the next one — without that, rows tying on the lead key are skipped.
  it('expands a composite chain into an OR of equality-pinned comparisons', () => {
    expect(buildKeysetWhere(NAME_THEN_ID, ['bob', 'u-5'])).toEqual({
      OR: [{ name: { lt: 'bob' } }, { name: 'bob', id: { gt: 'u-5' } }],
    });
  });
});
