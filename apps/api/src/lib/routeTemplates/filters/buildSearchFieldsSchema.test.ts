import { describe, expect, it } from 'bun:test';
import type { LensNarrowing } from '@inixiative/json-rules';
import { labelledId, lensFor } from '@template/db/lens';
import { FILTER_SOURCE_OPENAPI_KEY } from '@template/shared/rules';
import { buildSearchFieldsSchema } from '#/lib/routeTemplates/filters/buildSearchFieldsSchema';
import { createTestApp } from '#tests/createTestApp';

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

  it('offers a related row, never its foreign key', () => {
    const integrationSchema = buildSearchFieldsSchema({
      parent: lensFor('Integration'),
      root: { relations: { integrationFamily: labelledId() } },
    });
    const accepts = (value: unknown) => integrationSchema?.safeParse(value).success;
    expect(accepts({ integrationFamily: { id: { equals: 'x' } } })).toBe(true);
    expect(accepts({ integrationFamilyId: { equals: 'x' } })).toBe(false);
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
    // searchToPrismaWhere accepts a combinator at any node; only the advertised (typed) surface is
    // narrowed, because a recursive schema cannot be serialized into the OpenAPI doc.
    bad({ AND: [{ AND: [{ name: { contains: 'a' } }] }] });
    bad({ AND: [{ OR: [{ name: { contains: 'a' } }] }] });
    bad({ OR: [{ AND: [{ name: { contains: 'a' } }] }] });
  });

  it('accepts a bare value (no operator) — defaults to the field operator at runtime', () => {
    ok({ name: 'dragon' });
    ok({ organizationUsers: { some: { role: 'admin' } } });
  });

  it('marks sourced filter leaves with x-source metadata in OpenAPI', () => {
    const sourcedSchema = buildSearchFieldsSchema({
      parent: lensFor('Integration'),
      root: { picks: ['name'], relations: { integrationFamily: labelledId() } },
    });
    if (!sourcedSchema) throw new Error('expected a schema');

    const { app } = createTestApp();
    app.openAPIRegistry.register('SearchFields', sourcedSchema);
    const doc = app.getOpenAPI31Document({
      openapi: '3.1.0',
      info: { title: 'test', version: '1.0.0' },
    });
    const root = doc.components?.schemas?.SearchFields as Record<string, unknown>;
    const props = root.properties as Record<string, Record<string, unknown>>;
    const familyProps = props.integrationFamily.properties as Record<
      string,
      Record<string, unknown>
    >;
    expect(props.name[FILTER_SOURCE_OPENAPI_KEY]).toBeUndefined();
    expect(familyProps.id[FILTER_SOURCE_OPENAPI_KEY]).toEqual({ kind: 'endpoint' });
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

  it('allows null on nullable fields (equals/not/bare/in)', () => {
    expect(schema.safeParse({ name: null }).success).toBe(true);
    expect(schema.safeParse({ name: { equals: null } }).success).toBe(true);
    expect(schema.safeParse({ name: { not: null } }).success).toBe(true);
    expect(schema.safeParse({ name: { in: ['a', null] } }).success).toBe(true);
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

  it('rejects { $field } on scalar list and enum list fields', () => {
    const scalarListSchema = buildSearchFieldsSchema({
      parent: lensFor('Entitlement'),
      root: { picks: ['actions'] },
    });
    expect(
      scalarListSchema?.safeParse({ actions: { equals: { $field: 'actions' } } }).success,
    ).toBe(false);

    const enumListSchema = buildSearchFieldsSchema({
      parent: lensFor('Contact'),
      root: { picks: ['acceptedKinds'] },
    });
    expect(
      enumListSchema?.safeParse({ acceptedKinds: { equals: { $field: 'acceptedKinds' } } }).success,
    ).toBe(false);
  });
});
