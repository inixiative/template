import { describe, expect, it } from 'bun:test';
import type { LensNarrowing } from '@inixiative/json-rules';
import { lensFor } from '@template/db/lens';
import { buildSearchFieldsSchema } from '#/lib/routeTemplates/filters/buildSearchFieldsSchema';
import { toOpenApi } from '#/lib/routeTemplates/utils/toOpenApi';

// User → organizationUsers (to-many) → role (enum: owner/admin/member/viewer), narrowed to admin/member.
const userLens: LensNarrowing = {
  parent: lensFor('User'),
  root: {
    picks: ['name', 'email', 'createdAt'],
    relations: {
      organizationUsers: { picks: ['role', 'createdAt'], enumPicks: { role: ['admin', 'member'] } },
    },
  },
};

describe('buildSearchFieldsSchema', () => {
  const schema = buildSearchFieldsSchema(userLens);
  if (!schema) throw new Error('expected a schema');
  const ok = (v: unknown) => expect(schema.safeParse(v).success).toBe(true);
  const bad = (v: unknown) => expect(schema.safeParse(v).success).toBe(false);

  it('String: allows contains, rejects gt (operators from validOperatorsForField)', () => {
    ok({ name: { contains: 'a' } });
    bad({ name: { gt: 'a' } });
  });

  it('DateTime: allows gt, rejects in (server allows no in/notIn on DateTime)', () => {
    ok({ createdAt: { gt: '2020-01-01' } });
    bad({ createdAt: { in: ['2020-01-01'] } });
  });

  it('to-many relation: full some/every/none', () => {
    ok({ organizationUsers: { some: { role: { equals: 'admin' } } } });
    ok({ organizationUsers: { every: { role: { equals: 'member' } } } });
    ok({ organizationUsers: { none: { role: { equals: 'admin' } } } });
  });

  it('enum comes narrowed: accepts narrowed value, rejects out-of-narrowing value', () => {
    ok({ organizationUsers: { some: { role: { equals: 'admin' } } } });
    bad({ organizationUsers: { some: { role: { equals: 'owner' } } } });
  });

  it('rejects unknown fields (strict)', () => {
    bad({ notAField: { equals: 'x' } });
  });

  it('accepts AND at the root, and keeps each child strict', () => {
    ok({ AND: [{ name: { contains: 'a' } }] });
    ok({
      AND: [
        { name: { contains: 'a' } },
        { organizationUsers: { some: { role: { equals: 'admin' } } } },
      ],
    });
    bad({ AND: [{ notAField: { equals: 'x' } }] });
  });

  it('accepts OR at the root on the same terms', () => {
    ok({ OR: [{ name: { contains: 'a' } }] });
    ok({
      OR: [
        { name: { contains: 'a' } },
        { organizationUsers: { some: { role: { equals: 'admin' } } } },
      ],
    });
    bad({ OR: [{ notAField: { equals: 'x' } }] });
  });

  it('does NOT advertise a nested combinator — the schema is a bounded unroll, the wire is not', () => {
    // buildWhereClause accepts a combinator at any node; only the advertised (typed) surface is
    // narrowed, because a recursive schema cannot be serialized into the OpenAPI doc.
    bad({ AND: [{ AND: [{ name: { contains: 'a' } }] }] });
    bad({ AND: [{ OR: [{ name: { contains: 'a' } }] }] });
    bad({ OR: [{ AND: [{ name: { contains: 'a' } }] }] });
  });

  it('accepts a bare value (no operator) — defaults to the field operator at runtime', () => {
    ok({ name: 'dragon' });
    ok({ organizationUsers: { some: { role: 'admin' } } });
  });
});

describe('buildSearchFieldsSchema (json)', () => {
  const jsonLens: LensNarrowing = {
    parent: lensFor('Contact'),
    root: { picks: ['permissionRules'] },
  };
  const schema = buildSearchFieldsSchema(jsonLens);

  it('json field gets the open-ended JsonFilter', () => {
    expect(schema).toBeDefined();
    expect(schema?.safeParse({ permissionRules: { string_contains: 'x' } }).success).toBe(true);
    expect(schema?.safeParse({ permissionRules: { path: ['a', 'b'], equals: 'x' } }).success).toBe(
      true,
    );
  });
});

describe('buildSearchFieldsSchema — null + boolean values', () => {
  const lens: LensNarrowing = {
    parent: lensFor('User'),
    root: { picks: ['name', 'emailVerified'] },
  };
  const schema = buildSearchFieldsSchema(lens);
  if (!schema) throw new Error('expected a schema');

  it('allows null on equals/not (is-null / is-set)', () => {
    expect(schema.safeParse({ name: { equals: null } }).success).toBe(true);
    expect(schema.safeParse({ name: { not: null } }).success).toBe(true);
  });

  it('Boolean field takes a boolean value, rejects the string form', () => {
    expect(schema.safeParse({ emailVerified: { equals: true } }).success).toBe(true);
    expect(schema.safeParse({ emailVerified: { equals: 'true' } }).success).toBe(false);
  });
});

describe('buildSearchFieldsSchema — opt-in trigram searchOperators', () => {
  const lens: LensNarrowing = {
    parent: lensFor('User'),
    root: {
      picks: ['name', 'image'],
      relations: {
        contacts: { picks: ['valueKey', 'subtype'] },
        organizationUsers: {
          picks: ['role'],
          relations: {
            organization: { picks: ['name', 'slug'] },
          },
        },
      },
    },
  };

  it('rejects trigram operators by default when searchOperators is omitted', () => {
    const schema = buildSearchFieldsSchema(lens);
    expect(schema?.safeParse({ name: { wordSimilar: 'Phil' } }).success).toBe(false);
    expect(schema?.safeParse({ name: { similar: 'Phil' } }).success).toBe(false);
  });

  it('advertises only the opted-in trigram operators and only on TRIGRAM_FIELDS columns', () => {
    const wordOnly = buildSearchFieldsSchema(lens, { searchOperators: ['wordSimilar'] });
    expect(wordOnly?.safeParse({ name: { wordSimilar: 'Phil' } }).success).toBe(true);
    expect(wordOnly?.safeParse({ name: { similar: 'Phil' } }).success).toBe(false);
    expect(wordOnly?.safeParse({ image: { wordSimilar: 'Phil' } }).success).toBe(false);
    expect(
      wordOnly?.safeParse({
        organizationUsers: { some: { organization: { name: { wordSimilar: 'Acme' } } } },
      }).success,
    ).toBe(true);
    expect(
      wordOnly?.safeParse({
        contacts: { some: { subtype: { wordSimilar: 'work' } } },
      }).success,
    ).toBe(false);

    const both = buildSearchFieldsSchema(lens, { searchOperators: ['similar', 'wordSimilar'] });
    expect(both?.safeParse({ name: { similar: 'Phil' } }).success).toBe(true);
    expect(both?.safeParse({ name: { wordSimilar: 'Phil' } }).success).toBe(true);

    // Route-builder-only `searchOperators` is stripped from OpenAPI route configs.
    const openApiRoute = toOpenApi({
      method: 'get',
      path: '/users',
      responses: {},
      model: 'user',
      searchOperators: ['wordSimilar'],
    } as Parameters<typeof toOpenApi>[0]);
    expect(openApiRoute).not.toHaveProperty('searchOperators');
  });
});
