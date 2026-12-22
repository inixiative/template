import { describe, expect, it } from 'bun:test';
import type { LensNarrowing } from '@inixiative/json-rules';
import { lensFor } from '@template/db/lens';
import { buildSearchFieldsSchema } from '#/lib/routeTemplates/filters/buildSearchFieldsSchema';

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

  it('String: allows contains, rejects gt (operators from fieldFilterCapability)', () => {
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

  it('allows null on nullable fields (equals/not/bare/in) and rejects null on required fields', () => {
    const nullableAndRequired = buildSearchFieldsSchema({
      parent: lensFor('User'),
      root: { picks: ['name', 'email', 'emailVerified'] },
    });
    if (!nullableAndRequired) throw new Error('expected a schema');
    expect(nullableAndRequired.safeParse({ name: null }).success).toBe(true);
    expect(nullableAndRequired.safeParse({ name: { equals: null } }).success).toBe(true);
    expect(nullableAndRequired.safeParse({ name: { not: null } }).success).toBe(true);
    expect(nullableAndRequired.safeParse({ name: { in: ['a', null] } }).success).toBe(true);

    expect(nullableAndRequired.safeParse({ email: null }).success).toBe(false);
    expect(nullableAndRequired.safeParse({ email: { equals: null } }).success).toBe(false);
    expect(nullableAndRequired.safeParse({ email: { not: null } }).success).toBe(false);
    expect(nullableAndRequired.safeParse({ email: { in: ['a@b.com', null] } }).success).toBe(false);
    expect(nullableAndRequired.safeParse({ emailVerified: { equals: null } }).success).toBe(false);
  });

  it('Boolean field takes a boolean value, rejects the string form', () => {
    expect(schema.safeParse({ emailVerified: { equals: true } }).success).toBe(true);
    expect(schema.safeParse({ emailVerified: { equals: 'true' } }).success).toBe(false);
  });
});

describe('buildSearchFieldsSchema — field references ({ $field })', () => {
  const schema = buildSearchFieldsSchema(userLens);
  if (!schema) throw new Error('expected a schema');

  it('accepts { $field } on equals, not, lt, lte, gt, gte for scalar and enum fields', () => {
    expect(schema.safeParse({ name: { equals: { $field: 'email' } } }).success).toBe(true);
    expect(schema.safeParse({ name: { not: { $field: 'email' } } }).success).toBe(true);
    expect(schema.safeParse({ createdAt: { gt: { $field: 'updatedAt' } } }).success).toBe(true);
    expect(
      schema.safeParse({
        organizationUsers: { some: { role: { equals: { $field: 'role' } } } },
      }).success,
    ).toBe(true);
  });

  it('rejects { $field } on contains, in, bare leaves, and malformed or forbidden tokens', () => {
    expect(schema.safeParse({ name: { contains: { $field: 'email' } } }).success).toBe(false);
    expect(schema.safeParse({ name: { in: [{ $field: 'email' }] } }).success).toBe(false);
    expect(schema.safeParse({ name: { $field: 'email' } }).success).toBe(false);
    expect(schema.safeParse({ name: { equals: { $field: '' } } }).success).toBe(false);
    expect(schema.safeParse({ name: { equals: { $field: 'bad value' } } }).success).toBe(false);
    expect(schema.safeParse({ name: { equals: { $field: '__proto__' } } }).success).toBe(false);
    expect(schema.safeParse({ name: { equals: { $field: 'email', extra: 1 } } }).success).toBe(
      false,
    );
  });

  it('rejects { $field } on scalar list and enum list fields and advertises Prisma list operators', () => {
    const scalarListSchema = buildSearchFieldsSchema({
      parent: lensFor('Entitlement'),
      root: { picks: ['actions'] },
    });
    expect(scalarListSchema).toBeDefined();
    expect(scalarListSchema?.safeParse({ actions: 'read' }).success).toBe(true);
    expect(scalarListSchema?.safeParse({ actions: { has: 'read' } }).success).toBe(true);
    expect(scalarListSchema?.safeParse({ actions: { hasSome: ['read', 'write'] } }).success).toBe(
      true,
    );
    expect(scalarListSchema?.safeParse({ actions: { hasEvery: ['read'] } }).success).toBe(true);
    expect(scalarListSchema?.safeParse({ actions: { equals: ['read'] } }).success).toBe(true);
    expect(scalarListSchema?.safeParse({ actions: { isEmpty: true } }).success).toBe(true);
    expect(scalarListSchema?.safeParse({ actions: { contains: 'read' } }).success).toBe(false);
    expect(
      scalarListSchema?.safeParse({ actions: { equals: { $field: 'actions' } } }).success,
    ).toBe(false);

    const enumListSchema = buildSearchFieldsSchema({
      parent: lensFor('Contact'),
      root: { picks: ['acceptedKinds'] },
    });
    expect(enumListSchema).toBeDefined();
    expect(enumListSchema?.safeParse({ acceptedKinds: 'platform' }).success).toBe(true);
    expect(enumListSchema?.safeParse({ acceptedKinds: { has: 'activity' } }).success).toBe(true);
    expect(enumListSchema?.safeParse({ acceptedKinds: { hasSome: ['platform'] } }).success).toBe(
      true,
    );
    expect(enumListSchema?.safeParse({ acceptedKinds: { isEmpty: false } }).success).toBe(true);
    expect(enumListSchema?.safeParse({ acceptedKinds: { has: 'bogus' } }).success).toBe(false);
    expect(
      enumListSchema?.safeParse({ acceptedKinds: { equals: { $field: 'acceptedKinds' } } }).success,
    ).toBe(false);
  });
});

describe('buildSearchFieldsSchema — scalar capabilities & mode', () => {
  const schema = buildSearchFieldsSchema(userLens);
  if (!schema) throw new Error('expected a schema');

  it('aligns schema with runtime for Float, mode, standalone mode, Json bare symbols, DateTime bare booleans, and null in `in`', () => {
    const settingSchema = buildSearchFieldsSchema({
      parent: lensFor('Setting'),
      root: { picks: ['valueNumber'] },
    });
    expect(settingSchema?.safeParse({ valueNumber: { gt: '1.5' } }).success).toBe(true);
    expect(settingSchema?.safeParse({ valueNumber: { gt: 1.5 } }).success).toBe(true);

    expect(schema.safeParse({ name: { contains: 'a', mode: 'insensitive' } }).success).toBe(true);
    expect(schema.safeParse({ name: { mode: 'insensitive' } }).success).toBe(false);
    expect(schema.safeParse({ name: { contains: 'a', mode: 'bogus' } }).success).toBe(false);
    expect(schema.safeParse({ createdAt: true }).success).toBe(false);
    expect(schema.safeParse({ name: { in: ['a', null] } }).success).toBe(true);
    expect(schema.safeParse({ name: { notIn: ['a', null] } }).success).toBe(false);

    const contactSchema = buildSearchFieldsSchema({
      parent: lensFor('Contact'),
      root: { picks: ['permissionRules'] },
    });
    expect(contactSchema?.safeParse({ permissionRules: false }).success).toBe(true);
    expect(contactSchema?.safeParse({ permissionRules: null }).success).toBe(true);
    expect(contactSchema?.safeParse({ permissionRules: 'plain' }).success).toBe(false);
  });
});

describe('buildSearchFieldsSchema — trigram operators', () => {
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

  it('advertises similar and wordSimilar only on columns with a trigram index', () => {
    const schema = buildSearchFieldsSchema(lens);
    expect(schema?.safeParse({ name: { wordSimilar: 'Phil' } }).success).toBe(true);
    expect(schema?.safeParse({ name: { similar: 'Phil' } }).success).toBe(true);
    expect(schema?.safeParse({ image: { wordSimilar: 'Phil' } }).success).toBe(false);
    expect(
      schema?.safeParse({
        organizationUsers: { some: { organization: { name: { wordSimilar: 'Acme' } } } },
      }).success,
    ).toBe(true);
    expect(
      schema?.safeParse({
        contacts: { some: { subtype: { wordSimilar: 'work' } } },
      }).success,
    ).toBe(false);
  });
});
