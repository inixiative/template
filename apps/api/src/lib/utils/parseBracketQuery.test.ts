import { describe, expect, it } from 'bun:test';
import { parseBracketQuery } from '#/lib/utils/parseBracketQuery';

const recordOf = (url: string) => parseBracketQuery(url).record;

describe('parseBracketQuery', () => {
  it('parses single-level bracket notation', () => {
    const url = '?filters[status]=active&filters[type]=admin';
    const result = recordOf(url);

    expect(result).toEqual({
      filters: {
        status: 'active',
        type: 'admin',
      },
    });
  });

  it('parses multi-level bracket notation', () => {
    const url = '?searchFields[user][name][contains]=dragon';
    const result = recordOf(url);

    expect(result).toEqual({
      searchFields: {
        user: {
          name: {
            contains: 'dragon',
          },
        },
      },
    });
  });

  it('merges multiple params at same path', () => {
    const url =
      '?searchFields[user][name][contains]=dragon&searchFields[user][createdAt][gte]=2024-01-01';
    const result = recordOf(url);

    expect(result).toEqual({
      searchFields: {
        user: {
          name: {
            contains: 'dragon',
          },
          createdAt: {
            gte: '2024-01-01',
          },
        },
      },
    });
  });

  it('collects repeated leaf params into arrays', () => {
    const url =
      '?searchFields[type][in]=inviteOrganizationUser&searchFields[type][in]=transferSpace&searchFields[status][notIn]=denied&searchFields[status][notIn]=canceled';
    const result = recordOf(url);

    expect(result).toEqual({
      searchFields: {
        type: {
          in: ['inviteOrganizationUser', 'transferSpace'],
        },
        status: {
          notIn: ['denied', 'canceled'],
        },
      },
    });
  });

  it('handles URL encoding', () => {
    const url = '?filters[name]=John%20Doe';
    const result = recordOf(url);

    expect(result).toEqual({
      filters: {
        name: 'John Doe',
      },
    });
  });

  it('handles plus signs as spaces', () => {
    const url = '?filters[name]=John+Doe';
    const result = recordOf(url);

    expect(result).toEqual({
      filters: {
        name: 'John Doe',
      },
    });
  });

  it('does not double-decode: literal % survives and encoded + stays a plus', () => {
    expect(recordOf('?filters[promo]=50%25off')).toEqual({
      filters: { promo: '50%off' },
    });
    expect(recordOf('?filters[email]=a%2Bb%40x.com')).toEqual({
      filters: { email: 'a+b@x.com' },
    });
  });

  it('ignores non-bracket params', () => {
    const url = '?page=1&filters[status]=active&limit=10';
    const result = recordOf(url);

    expect(result).toEqual({
      filters: {
        status: 'active',
      },
    });
  });

  it('handles deep nesting', () => {
    const url = '?data[level1][level2][level3][level4]=value';
    const result = recordOf(url);

    expect(result).toEqual({
      data: {
        level1: {
          level2: {
            level3: {
              level4: 'value',
            },
          },
        },
      },
    });
  });

  it('handles empty values', () => {
    const url = '?filters[status]=';
    const result = recordOf(url);

    expect(result).toEqual({
      filters: {
        status: '',
      },
    });
  });

  it('trims whitespace from values', () => {
    const url = '?filters[name]=%20%20John%20Doe%20%20';
    const result = recordOf(url);

    expect(result).toEqual({
      filters: {
        name: 'John Doe',
      },
    });
  });
});

describe('parseBracketQuery — symbol values ([:] marker)', () => {
  it('casts [:]-marked null/true/false to symbols', () => {
    expect(recordOf('?searchFields[a][equals][:]=null').searchFields).toEqual({
      a: { equals: null },
    });
    expect(recordOf('?searchFields[a][equals][:]=true').searchFields).toEqual({
      a: { equals: true },
    });
    expect(recordOf('?searchFields[a][equals][:]=false').searchFields).toEqual({
      a: { equals: false },
    });
  });

  it('keeps plain (un-marked) values as strings', () => {
    expect(recordOf('?searchFields[a][equals]=null').searchFields).toEqual({
      a: { equals: 'null' },
    });
    expect(recordOf('?searchFields[a][equals]=true').searchFields).toEqual({
      a: { equals: 'true' },
    });
  });

  it('skips a [:] marker whose value is not a valid symbol and records an error without mutating record', () => {
    const bogus = parseBracketQuery('?searchFields[a][equals][:]=bogus');
    expect(bogus.record).toEqual({});
    expect(bogus.errors.searchFields).toBe("Invalid symbol value 'bogus'.");

    const bare = parseBracketQuery('?searchFields[name][:]=dragon');
    expect(bare.record).toEqual({});
    expect(bare.errors.searchFields).toBe("Invalid symbol value 'dragon'.");

    const mixed = parseBracketQuery('?searchFields[name][:]=dragon&searchFields[email]=a@b.com');
    expect(mixed.record.searchFields).toEqual({ email: 'a@b.com' });
    expect(mixed.errors.searchFields).toBe("Invalid symbol value 'dragon'.");
  });

  it('supports a bare [:] symbol value', () => {
    expect(recordOf('?searchFields[a][:]=null').searchFields).toEqual({ a: null });
  });

  it('casts lenient boolean spellings (0/1/t/f)', () => {
    expect(recordOf('?searchFields[a][equals][:]=1').searchFields).toEqual({
      a: { equals: true },
    });
    expect(recordOf('?searchFields[a][equals][:]=0').searchFields).toEqual({
      a: { equals: false },
    });
    expect(recordOf('?searchFields[a][equals][:]=t').searchFields).toEqual({
      a: { equals: true },
    });
    expect(recordOf('?searchFields[a][equals][:]=f').searchFields).toEqual({
      a: { equals: false },
    });
  });
});

describe('parseBracketQuery — number values ([$] marker)', () => {
  it('casts [$]-marked tokens to numbers', () => {
    expect(recordOf('?searchFields[age][gte][$]=18').searchFields).toEqual({
      age: { gte: 18 },
    });
    expect(recordOf('?searchFields[score][equals][$]=-2.5').searchFields).toEqual({
      score: { equals: -2.5 },
    });
  });

  it('keeps plain (un-marked) numeric values as strings', () => {
    expect(recordOf('?searchFields[age][gte]=18').searchFields).toEqual({
      age: { gte: '18' },
    });
  });

  it('collects repeated [$]-marked params into a number array', () => {
    expect(
      recordOf('?searchFields[score][in][$]=1&searchFields[score][in][$]=2').searchFields,
    ).toEqual({
      score: { in: [1, 2] },
    });
  });

  it('accumulates mixed-typed items at the same leaf', () => {
    const url = '?searchFields[a][in][$]=1&searchFields[a][in]=x&searchFields[a][in][:]=null';
    expect(recordOf(url).searchFields).toEqual({ a: { in: [1, 'x', null] } });
  });

  it('skips a [$] marker whose value is not a finite number and records an error without mutating record', () => {
    for (const [url, expectedValue] of [
      ['?searchFields[a][equals][$]=abc', 'abc'],
      ['?searchFields[a][equals][$]=Infinity', 'Infinity'],
      ['?searchFields[a][equals][$]=', ''],
    ] as const) {
      const parsed = parseBracketQuery(url);
      expect(parsed.record).toEqual({});
      expect(parsed.errors.searchFields).toBe(`Invalid number value '${expectedValue}'.`);
    }
  });

  it('supports a bare [$] number value', () => {
    expect(recordOf('?searchFields[a][$]=7').searchFields).toEqual({ a: 7 });
  });
});

describe('parseBracketQuery — prototype pollution', () => {
  it('does not write through a __proto__ segment', () => {
    parseBracketQuery('?searchFields[__proto__][polluted]=YES');
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });

  it('does not write through constructor/prototype segments', () => {
    parseBracketQuery('?searchFields[constructor][prototype][polluted]=YES');
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });

  it('drops the whole entry when a path segment is a prototype key', () => {
    // The dangerous keys name no real field, so the entire param is skipped — not even the
    // top-level `searchFields` slot is created for it.
    expect(recordOf('?searchFields[__proto__][zzz]=1')).toEqual({});
  });

  it('still parses a legitimately-named field unaffected', () => {
    expect(recordOf('?searchFields[name][equals]=ok').searchFields).toEqual({
      name: { equals: 'ok' },
    });
  });
});

describe('parseBracketQuery — field references ([@] marker)', () => {
  it('casts [@]-marked tokens into { $field } field references', () => {
    expect(recordOf('?searchFields[updatedAt][gt][@]=createdAt').searchFields).toEqual({
      updatedAt: { gt: { $field: 'createdAt' } },
    });
    expect(
      recordOf('?searchFields[tokens][some][expiresAt][gt][@]=createdAt').searchFields,
    ).toEqual({
      tokens: { some: { expiresAt: { gt: { $field: 'createdAt' } } } },
    });
    expect(recordOf('?searchFields[id][equals][@]=organization.id').searchFields).toEqual({
      id: { equals: { $field: 'organization.id' } },
    });
  });

  it('skips malformed, empty, or prototype-segment [@] values and records an error without mutating record', () => {
    for (const [url, expectedValue] of [
      ['?searchFields[a][equals][@]=', ''],
      ['?searchFields[a][equals][@]=bad value', 'bad value'],
      ['?searchFields[a][equals][@]=__proto__', '__proto__'],
    ] as const) {
      const parsed = parseBracketQuery(url);
      expect(parsed.record).toEqual({});
      expect(parsed.errors.searchFields).toBe(`Invalid field reference '${expectedValue}'.`);
    }
  });

  it('drops raw [$field] key segments and records an error on the root key without throwing', () => {
    const parsed = parseBracketQuery('?searchFields[label][equals][$field]=valueKey');
    expect(parsed.record).toEqual({});
    expect(parsed.errors.searchFields).toContain("Key segment '$field' is not allowed");
    expect(recordOf('?searchFields[label][equals][$field]=bad+value')).toEqual({});
  });

  it('does not mutate a parsed { $field } when a deeper sibling overwrites the same path', () => {
    const result = recordOf('?searchFields[a][@]=b&searchFields[a][equals]=literal').searchFields;
    expect(result).toEqual({ a: { equals: 'literal' } });
  });
});
