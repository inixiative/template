import { describe, expect, it } from 'bun:test';
import { buildFilterQuery, type FilterMap } from '@template/ui/lib/buildFilterQuery';

describe('buildFilterQuery', () => {
  it('emits no keys when state is empty', () => {
    expect(Object.keys(buildFilterQuery('', [], {}, []))).toEqual([]);
  });

  it('search + filter + orderBy all present', () => {
    expect(
      buildFilterQuery(
        'acme',
        ['name'],
        { status: { operator: 'in', value: ['sent', 'approved'] } },
        [{ field: 'createdAt', direction: 'desc' }],
      ),
    ).toEqual({
      search: 'acme',
      'searchFields[status][in]': ['sent', 'approved'],
      orderBy: ['createdAt:desc'],
    });
  });

  it('serializes plain field filters into bracket keys', () => {
    const query = buildFilterQuery('', [], { status: { operator: 'in', value: ['active'] } }, []);
    expect(query).toEqual({ 'searchFields[status][in]': 'active' });
  });

  it('serializes list field operators (hasSome, hasEvery, has, isEmpty)', () => {
    expect(
      buildFilterQuery(
        '',
        [],
        {
          acceptedKinds: { operator: 'hasSome', value: ['platform', 'activity'] },
          componentSlugs: { operator: 'hasEvery', value: ['header'] },
          tags: { operator: 'has', value: 'featured' },
          emptyList: { operator: 'isEmpty', value: false },
        },
        [],
      ),
    ).toEqual({
      'searchFields[acceptedKinds][hasSome]': ['platform', 'activity'],
      'searchFields[componentSlugs][hasEvery]': 'header',
      'searchFields[tags][has]': 'featured',
      'searchFields[emptyList][isEmpty][:]': 'false',
    });
  });

  describe('combinator keys', () => {
    it('emits one indexed child per group under AND', () => {
      const filters: FilterMap = {
        AND: [
          { 'tokens.some.name': { operator: 'equals', value: 'tok-a' } },
          { 'tokens.some.name': { operator: 'equals', value: 'tok-b' } },
        ],
      };
      const query = buildFilterQuery('', [], filters, []);
      expect(query).toEqual({
        'searchFields[AND][0][tokens][some][name][equals]': 'tok-a',
        'searchFields[AND][1][tokens][some][name][equals]': 'tok-b',
      });
    });

    it('a group may carry several clauses, merged like top-level filters', () => {
      const filters: FilterMap = {
        AND: [
          {
            'enrichments.some.value': { operator: 'in', value: ['EMEA'] },
            'enrichments.some.fieldKey': { operator: 'equals', value: 'businessUnit' },
          },
        ],
      };
      const query = buildFilterQuery('', [], filters, []);
      expect(query).toEqual({
        'searchFields[AND][0][enrichments][some][value][in]': 'EMEA',
        'searchFields[AND][0][enrichments][some][fieldKey][equals]': 'businessUnit',
      });
    });

    it('drops empty groups and re-indexes the rest; drops the combinator when all groups are empty', () => {
      const withOneLive: FilterMap = {
        AND: [
          { status: { operator: 'in', value: [] } },
          { status: { operator: 'equals', value: 'a' } },
        ],
      };
      expect(buildFilterQuery('', [], withOneLive, [])).toEqual({
        'searchFields[AND][0][status][equals]': 'a',
      });

      const allEmpty: FilterMap = { AND: [{ status: { operator: 'in', value: [] } }] };
      expect(buildFilterQuery('', [], allEmpty, [])).toEqual({});
    });

    it('combinators nest', () => {
      const filters: FilterMap = {
        AND: [
          {
            OR: [
              { status: { operator: 'equals', value: 'a' } },
              { status: { operator: 'equals', value: 'b' } },
            ],
          },
        ],
      };
      const query = buildFilterQuery('', [], filters, []);
      expect(query).toEqual({
        'searchFields[AND][0][OR][0][status][equals]': 'a',
        'searchFields[AND][0][OR][1][status][equals]': 'b',
      });
    });

    it('combinator groups coexist with plain filters', () => {
      const filters: FilterMap = {
        status: { operator: 'equals', value: 'active' },
        AND: [{ 'tokens.some.name': { operator: 'equals', value: 'tok-a' } }],
      };
      const query = buildFilterQuery('', [], filters, []);
      expect(query).toEqual({
        'searchFields[status][equals]': 'active',
        'searchFields[AND][0][tokens][some][name][equals]': 'tok-a',
      });
    });
  });

  // The FilterMap index signature can't be narrowed to reject a non-array under a combinator key
  // (an open string index and typed AND/OR keys are mutually exclusive in TS), so addFilters is
  // the gate. A shared render primitive must never throw on a malformed map — it drops the bad
  // slot, the same outcome the server reaches by 400ing the equivalent wire.
  describe('malformed input never throws', () => {
    it('an absent combinator (undefined) is skipped, not dereferenced', () => {
      // The reference-board default load: `filters.AND = enrichments?.map(...)` is undefined when
      // no form-field filter is active, and the key is assigned rather than omitted.
      const filters = {
        status: { operator: 'equals', value: 'active' },
        AND: undefined,
      } as unknown as FilterMap;
      expect(buildFilterQuery('', [], filters, [])).toEqual({
        'searchFields[status][equals]': 'active',
      });
    });

    it('a scalar clause under a combinator key is dropped, not mapped over', () => {
      const filters = { AND: { operator: 'equals', value: 'x' } } as unknown as FilterMap;
      expect(buildFilterQuery('', [], filters, [])).toEqual({});
    });

    it('a null value is skipped', () => {
      const filters = { status: null, AND: null } as unknown as FilterMap;
      expect(buildFilterQuery('', [], filters, [])).toEqual({});
    });

    it('a scalar value under an array operator is dropped (in/notIn require an array)', () => {
      // The value shape must match the operator, like the engine's Rule: `in` takes an array. A
      // bare scalar would otherwise serialize as `in: 'abc'`, a wrong query the server 400s.
      const filters = { name: { operator: 'in', value: 'abc' } } as unknown as FilterMap;
      expect(buildFilterQuery('', [], filters, [])).toEqual({});
    });

    it('an array value under a scalar operator is dropped (equals takes a scalar)', () => {
      const filters = { name: { operator: 'equals', value: ['a', 'b'] } } as unknown as FilterMap;
      expect(buildFilterQuery('', [], filters, [])).toEqual({});
    });

    it('a non-map group under a combinator key is dropped, not recursed into', () => {
      const filters = {
        AND: ['nope', null, { status: { operator: 'equals', value: 'a' } }],
      } as unknown as FilterMap;
      expect(buildFilterQuery('', [], filters, [])).toEqual({
        'searchFields[AND][0][status][equals]': 'a',
      });
    });

    it('a group-array under a plain field key is dropped, not treated as clauses', () => {
      const filters = {
        tokens: [{ name: { operator: 'contains', value: 'x' } }],
      } as unknown as FilterMap;
      expect(buildFilterQuery('', [], filters, [])).toEqual({});
    });
  });

  // The wire and the server already carry typed values: `[:]` marks a symbol (null/boolean),
  // `[$]` marks a number, both parsed back to the real type server-side. FilterState carries the
  // real type so those markers get used — a string-only leaf would force every value to text.
  // `null` is a value (match IS NULL); `undefined` is the absence of a filter.
  describe('typed scalar values', () => {
    it('serializes null via the symbol marker (match IS NULL)', () => {
      const filters: FilterMap = { tier: { operator: 'equals', value: null } };
      expect(buildFilterQuery('', [], filters, [])).toEqual({
        'searchFields[tier][equals][:]': 'null',
      });
    });

    it('serializes false via the symbol marker, not dropped as falsy', () => {
      const filters: FilterMap = { isActive: { operator: 'equals', value: false } };
      expect(buildFilterQuery('', [], filters, [])).toEqual({
        'searchFields[isActive][equals][:]': 'false',
      });
    });

    it('serializes numbers via the number marker, including zero', () => {
      expect(buildFilterQuery('', [], { age: { operator: 'gte', value: 30 } }, [])).toEqual({
        'searchFields[age][gte][$]': '30',
      });
      expect(buildFilterQuery('', [], { rank: { operator: 'equals', value: 0 } }, [])).toEqual({
        'searchFields[rank][equals][$]': '0',
      });
    });

    it('carries typed values inside an `in` list', () => {
      const filters: FilterMap = { tier: { operator: 'in', value: ['gold', null] } };
      expect(buildFilterQuery('', [], filters, [])).toEqual({
        'searchFields[tier][in]': 'gold',
        'searchFields[tier][in][:]': 'null',
      });
    });

    it('undefined is the absence of a filter — the key is dropped', () => {
      const filters = { tier: { operator: 'equals', value: undefined } } as unknown as FilterMap;
      expect(buildFilterQuery('', [], filters, [])).toEqual({});
    });
  });
});

describe('buildFilterQuery — search', () => {
  it('forwards the raw term as the top-level search param (BE fans it out)', () => {
    expect(buildFilterQuery('foo', ['name', 'email'], {}, [])).toEqual({ search: 'foo' });
  });

  it('no search key when the term is empty', () => {
    expect(buildFilterQuery('', ['name'], {}, [])).toEqual({});
  });

  it('no searchableFields: search is suppressed (nothing to search against)', () => {
    expect(buildFilterQuery('acme', [], {}, [])).toEqual({});
  });
});

describe('buildFilterQuery — operators', () => {
  it.each<[string, FilterMap, Record<string, unknown>]>([
    [
      'in with several values emits an array',
      { status: { operator: 'in', value: ['sent', 'approved'] } },
      { 'searchFields[status][in]': ['sent', 'approved'] },
    ],
    [
      'notIn with several values emits an array',
      { status: { operator: 'notIn', value: ['draft', 'canceled'] } },
      { 'searchFields[status][notIn]': ['draft', 'canceled'] },
    ],
    ['in with no values emits nothing', { status: { operator: 'in', value: [] } }, {}],
    [
      'gt, lt and not flow through as single values',
      {
        a: { operator: 'gt', value: '1' },
        b: { operator: 'lt', value: '2' },
        c: { operator: 'not', value: '3' },
      },
      {
        'searchFields[a][gt]': '1',
        'searchFields[b][lt]': '2',
        'searchFields[c][not]': '3',
      },
    ],
    [
      'gte and lte clauses merge into a range on one field',
      {
        pointsAmount: [
          { operator: 'gte', value: '100' },
          { operator: 'lte', value: '900' },
        ],
      },
      { 'searchFields[pointsAmount][gte]': '100', 'searchFields[pointsAmount][lte]': '900' },
    ],
    [
      'sibling relation fields share a prefix without collision',
      {
        'sourceUser.name': { operator: 'contains', value: 'john' },
        'sourceUser.email': { operator: 'contains', value: '@example.com' },
      },
      {
        'searchFields[sourceUser][name][contains]': 'john',
        'searchFields[sourceUser][email][contains]': '@example.com',
      },
    ],
  ])('%s', (_, filters, expected) => {
    expect(buildFilterQuery('', [], filters, [])).toEqual(expected);
  });
});

describe('buildFilterQuery — orderBy', () => {
  it('several fields keep their order, relation paths included', () => {
    expect(
      buildFilterQuery('', [], {}, [
        { field: 'createdAt', direction: 'desc' },
        { field: 'organizationUser.role', direction: 'asc' },
      ]),
    ).toEqual({ orderBy: ['createdAt:desc', 'organizationUser.role:asc'] });
  });
});

describe('buildFilterQuery — field references ([@])', () => {
  it('serializes { $field } values on comparison operators with the [@] marker', () => {
    const query = buildFilterQuery(
      '',
      [],
      {
        updatedAt: { operator: 'gt', value: { $field: 'createdAt' } },
        'tokens.some.expiresAt': { operator: 'lte', value: { $field: 'createdAt' } },
      },
      [],
    );
    expect(query).toEqual({
      'searchFields[updatedAt][gt][@]': 'createdAt',
      'searchFields[tokens][some][expiresAt][lte][@]': 'createdAt',
    });
  });

  it('drops { $field } on unsupported operators or invalid tokens', () => {
    const query = buildFilterQuery(
      '',
      [],
      {
        name: { operator: 'contains', value: { $field: 'email' } as never },
        status: { operator: 'in', value: [{ $field: 'other' }] as never },
        label: { operator: 'equals', value: { $field: 'bad value' } },
        email: { operator: 'equals', value: { $field: '__proto__' } },
      },
      [],
    );
    expect(query).toEqual({});
  });
});
