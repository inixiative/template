import { describe, expect, it } from 'bun:test';
import { parseBracketNotation } from '#/lib/utils/parseBracketNotation';

describe('parseBracketNotation', () => {
  it('parses single-level bracket notation', () => {
    const url = '?filters[status]=active&filters[type]=admin';
    const result = parseBracketNotation(url);

    expect(result).toEqual({
      filters: {
        status: 'active',
        type: 'admin',
      },
    });
  });

  it('parses multi-level bracket notation', () => {
    const url = '?searchFields[user][name][contains]=dragon';
    const result = parseBracketNotation(url);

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
    const result = parseBracketNotation(url);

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
    const result = parseBracketNotation(url);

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
    const result = parseBracketNotation(url);

    expect(result).toEqual({
      filters: {
        name: 'John Doe',
      },
    });
  });

  it('handles plus signs as spaces', () => {
    const url = '?filters[name]=John+Doe';
    const result = parseBracketNotation(url);

    expect(result).toEqual({
      filters: {
        name: 'John Doe',
      },
    });
  });

  it('does not double-decode: literal % survives and encoded + stays a plus', () => {
    expect(parseBracketNotation('?filters[promo]=50%25off')).toEqual({
      filters: { promo: '50%off' },
    });
    expect(parseBracketNotation('?filters[email]=a%2Bb%40x.com')).toEqual({
      filters: { email: 'a+b@x.com' },
    });
  });

  it('ignores non-bracket params', () => {
    const url = '?page=1&filters[status]=active&limit=10';
    const result = parseBracketNotation(url);

    expect(result).toEqual({
      filters: {
        status: 'active',
      },
    });
  });

  it('handles deep nesting', () => {
    const url = '?data[level1][level2][level3][level4]=value';
    const result = parseBracketNotation(url);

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
    const result = parseBracketNotation(url);

    expect(result).toEqual({
      filters: {
        status: '',
      },
    });
  });

  it('trims whitespace from values', () => {
    const url = '?filters[name]=%20%20John%20Doe%20%20';
    const result = parseBracketNotation(url);

    expect(result).toEqual({
      filters: {
        name: 'John Doe',
      },
    });
  });

  it('preserves literal ? inside query values', () => {
    expect(
      parseBracketNotation('?searchFields[url][equals]=https://x.com?a=1').searchFields,
    ).toEqual({
      url: { equals: 'https://x.com?a=1' },
    });
  });

  it('rejects malformed bracket keys under searchFields with HTTP 400 (never silent drop)', () => {
    for (const bad of [
      '?searchFields[label][equals]x=a',
      '?searchFields[label][equals=a',
      '?searchFields[]=a',
      '?searchFields[label][]=a',
      '?searchFields[a[b]=c',
    ]) {
      expect(() => parseBracketNotation(bad, 'searchFields')).toThrow(/Invalid query parameter/);
    }
  });

  it('ignores malformed bracket keys under other root keys when scoped to a rootKey', () => {
    expect(
      parseBracketNotation(
        '?other[label][equals]x=a&other[]=1&searchFields[name][equals]=ok',
        'searchFields',
      ),
    ).toEqual({
      searchFields: { name: { equals: 'ok' } },
    });
  });

  it('rejects Object.prototype property names as [:] symbols while allowing safe keys', () => {
    expect(() => parseBracketNotation('?searchFields[a][equals][:]=toString')).toThrow(
      "Invalid symbol value 'toString' in 'searchFields'.",
    );
    expect(parseBracketNotation('?searchFields[toString][equals]=ok').searchFields).toEqual({
      toString: { equals: 'ok' },
    });
  });
});

describe('parseBracketNotation — symbol values ([:] marker)', () => {
  it('casts [:]-marked null/true/false to symbols', () => {
    expect(parseBracketNotation('?searchFields[a][equals][:]=null').searchFields).toEqual({
      a: { equals: null },
    });
    expect(parseBracketNotation('?searchFields[a][equals][:]=true').searchFields).toEqual({
      a: { equals: true },
    });
    expect(parseBracketNotation('?searchFields[a][equals][:]=false').searchFields).toEqual({
      a: { equals: false },
    });
  });

  it('keeps plain (un-marked) values as strings', () => {
    expect(parseBracketNotation('?searchFields[a][equals]=null').searchFields).toEqual({
      a: { equals: 'null' },
    });
    expect(parseBracketNotation('?searchFields[a][equals]=true').searchFields).toEqual({
      a: { equals: 'true' },
    });
  });

  it('rejects a [:] marker whose value is not a valid symbol with HTTP 400 (no silent drop)', () => {
    expect(() => parseBracketNotation('?searchFields[a][equals][:]=bogus')).toThrow(
      "Invalid symbol value 'bogus' in 'searchFields'.",
    );
    expect(() => parseBracketNotation('?searchFields[name][:]=dragon')).toThrow(
      "Invalid symbol value 'dragon' in 'searchFields'.",
    );
    expect(() =>
      parseBracketNotation('?searchFields[label][contains]=a&searchFields[label][not][:]=maybe'),
    ).toThrow("Invalid symbol value 'maybe' in 'searchFields'.");
  });

  it('supports a bare [:] symbol value', () => {
    expect(parseBracketNotation('?searchFields[a][:]=null').searchFields).toEqual({ a: null });
  });

  it('casts lenient boolean spellings (0/1/t/f)', () => {
    expect(parseBracketNotation('?searchFields[a][equals][:]=1').searchFields).toEqual({
      a: { equals: true },
    });
    expect(parseBracketNotation('?searchFields[a][equals][:]=0').searchFields).toEqual({
      a: { equals: false },
    });
    expect(parseBracketNotation('?searchFields[a][equals][:]=t').searchFields).toEqual({
      a: { equals: true },
    });
    expect(parseBracketNotation('?searchFields[a][equals][:]=f').searchFields).toEqual({
      a: { equals: false },
    });
  });
});

describe('parseBracketNotation — number values ([$] marker)', () => {
  it('casts [$]-marked tokens to numbers', () => {
    expect(parseBracketNotation('?searchFields[age][gte][$]=18').searchFields).toEqual({
      age: { gte: 18 },
    });
    expect(parseBracketNotation('?searchFields[score][equals][$]=-2.5').searchFields).toEqual({
      score: { equals: -2.5 },
    });
  });

  it('keeps plain (un-marked) numeric values as strings', () => {
    expect(parseBracketNotation('?searchFields[age][gte]=18').searchFields).toEqual({
      age: { gte: '18' },
    });
  });

  it('collects repeated [$]-marked params into a number array', () => {
    expect(
      parseBracketNotation('?searchFields[score][in][$]=1&searchFields[score][in][$]=2')
        .searchFields,
    ).toEqual({
      score: { in: [1, 2] },
    });
  });

  it('accumulates mixed-typed items at the same leaf', () => {
    const url = '?searchFields[a][in][$]=1&searchFields[a][in]=x&searchFields[a][in][:]=null';
    expect(parseBracketNotation(url).searchFields).toEqual({ a: { in: [1, 'x', null] } });
  });

  it('rejects a [$] marker whose value is not a finite number with HTTP 400', () => {
    expect(() => parseBracketNotation('?searchFields[a][equals][$]=abc')).toThrow(
      "Invalid number value 'abc' in 'searchFields'.",
    );
    expect(() => parseBracketNotation('?searchFields[a][equals][$]=Infinity')).toThrow(
      "Invalid number value 'Infinity' in 'searchFields'.",
    );
    expect(() => parseBracketNotation('?searchFields[a][equals][$]=')).toThrow(
      "Invalid number value '' in 'searchFields'.",
    );
  });

  it('supports a bare [$] number value', () => {
    expect(parseBracketNotation('?searchFields[a][$]=7').searchFields).toEqual({ a: 7 });
  });
});

describe('parseBracketNotation — prototype pollution', () => {
  it('rejects __proto__ segments with HTTP 400 without polluting Object.prototype', () => {
    expect(() => parseBracketNotation('?searchFields[__proto__][polluted]=YES')).toThrow(
      "Invalid query parameter segment '__proto__' in 'searchFields'.",
    );
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });

  it('rejects constructor/prototype segments with HTTP 400 without polluting Object.prototype', () => {
    expect(() =>
      parseBracketNotation('?searchFields[constructor][prototype][polluted]=YES'),
    ).toThrow("Invalid query parameter segment 'constructor' in 'searchFields'.");
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });

  it('ignores malformed params under other root keys when scoped to a rootKey', () => {
    expect(
      parseBracketNotation(
        '?other[:]=bogus&other[$field]=x&other[__proto__]=1&searchFields[name][equals]=ok',
        'searchFields',
      ),
    ).toEqual({
      searchFields: { name: { equals: 'ok' } },
    });
  });

  it('still parses a legitimately-named field unaffected', () => {
    expect(parseBracketNotation('?searchFields[name][equals]=ok').searchFields).toEqual({
      name: { equals: 'ok' },
    });
  });
});

describe('parseBracketNotation — field references ([@] marker)', () => {
  it('casts [@]-marked tokens into { $field } field references', () => {
    expect(parseBracketNotation('?searchFields[updatedAt][gt][@]=createdAt').searchFields).toEqual({
      updatedAt: { gt: { $field: 'createdAt' } },
    });
    expect(
      parseBracketNotation('?searchFields[tokens][some][expiresAt][gt][@]=createdAt').searchFields,
    ).toEqual({
      tokens: { some: { expiresAt: { gt: { $field: 'createdAt' } } } },
    });
    expect(
      parseBracketNotation('?searchFields[id][equals][@]=organization.id').searchFields,
    ).toEqual({
      id: { equals: { $field: 'organization.id' } },
    });
  });

  it('passes malformed [@] tokens through as { $field } so searchToPrismaWhere rejects them post-auth', () => {
    expect(parseBracketNotation('?searchFields[a][equals][@]=bad value').searchFields).toEqual({
      a: { equals: { $field: 'bad value' } },
    });
    expect(parseBracketNotation('?searchFields[a][equals][@]=__proto__').searchFields).toEqual({
      a: { equals: { $field: '__proto__' } },
    });
  });

  it('rejects raw [$field] key segments with HTTP 400 so field references only enter through [@]', () => {
    expect(() => parseBracketNotation('?searchFields[label][equals][$field]=valueKey')).toThrow(
      "Invalid query parameter segment '$field' in 'searchFields'.",
    );
    expect(() => parseBracketNotation('?searchFields[label][equals][$field]=bad+value')).toThrow(
      "Invalid query parameter segment '$field' in 'searchFields'.",
    );
  });

  it('rejects conflicting leaf-vs-object paths regardless of parameter order', () => {
    expect(() =>
      parseBracketNotation('?searchFields[a][@]=b&searchFields[a][equals]=literal'),
    ).toThrow(/Conflicting query parameter path/);
    expect(() =>
      parseBracketNotation('?searchFields[a][equals]=literal&searchFields[a][@]=b'),
    ).toThrow(/Conflicting query parameter path/);
    expect(() => parseBracketNotation('?searchFields[:]=null&searchFields[name]=alice')).toThrow(
      /Conflicting query parameter path/,
    );
    expect(() => parseBracketNotation('?searchFields[name]=alice&searchFields[:]=null')).toThrow(
      /Conflicting query parameter path/,
    );
  });
});
