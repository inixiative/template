import { describe, expect, it } from 'bun:test';
import type { LensNarrowing } from '@inixiative/json-rules';
import {
  db,
  fingerprintRawWhereLeaves,
  Prisma,
  RawWhereError,
  trigramFieldFilter,
} from '@template/db';
import { lensFor } from '@template/db/lens';
import { buildWhereClause } from '#/lib/prisma/buildWhereClause';
import type { BracketQueryRecord } from '#/lib/utils/parseBracketNotation';

describe('buildWhereClause', () => {
  describe('global search (single term, fan-out across fields)', () => {
    it('emits a case-insensitive OR across String fields', () => {
      const result = buildWhereClause({
        filterLens: { parent: lensFor('User'), root: { picks: ['name', 'email'] } },
        search: 'aron',
      });
      expect(result).toEqual({
        AND: [
          {
            OR: [
              { email: { contains: 'aron', mode: 'insensitive' } },
              { name: { contains: 'aron', mode: 'insensitive' } },
            ],
          },
        ],
      });
    });

    it('splits a multi-word search into per-token OR groups that AND together', () => {
      const result = buildWhereClause({
        filterLens: { parent: lensFor('User'), root: { picks: ['name', 'email'] } },
        search: 'aron smith',
      });
      expect(result).toEqual({
        AND: [
          {
            OR: [
              { email: { contains: 'aron', mode: 'insensitive' } },
              { name: { contains: 'aron', mode: 'insensitive' } },
            ],
          },
          {
            OR: [
              { email: { contains: 'smith', mode: 'insensitive' } },
              { name: { contains: 'smith', mode: 'insensitive' } },
            ],
          },
        ],
      });
    });

    it('collapses extra whitespace and ignores a blank search', () => {
      expect(
        buildWhereClause({
          filterLens: { parent: lensFor('User'), root: { picks: ['name'] } },
          search: '   ',
        }),
      ).toEqual({});
      expect(
        buildWhereClause({
          filterLens: { parent: lensFor('User'), root: { picks: ['name'] } },
          search: '  aron   smith  ',
        }),
      ).toEqual({
        AND: [
          { OR: [{ name: { contains: 'aron', mode: 'insensitive' } }] },
          { OR: [{ name: { contains: 'smith', mode: 'insensitive' } }] },
        ],
      });
    });

    it('walks a to-one relation path as plain nesting', () => {
      const result = buildWhereClause({
        filterLens: {
          parent: lensFor('Inquiry'),
          root: { picks: [], relations: { sourceUser: { picks: ['name', 'email'] } } },
        },
        search: 'aron',
      });
      expect(result).toEqual({
        AND: [
          {
            OR: [
              { sourceUser: { email: { contains: 'aron', mode: 'insensitive' } } },
              { sourceUser: { name: { contains: 'aron', mode: 'insensitive' } } },
            ],
          },
        ],
      });
    });

    it('wraps a to-many relation path in `some`', () => {
      const result = buildWhereClause({
        filterLens: {
          parent: lensFor('User'),
          root: { picks: ['name'], relations: { tokens: { picks: ['name'] } } },
        },
        search: 'prod',
      });
      expect(result).toEqual({
        AND: [
          {
            OR: [
              { name: { contains: 'prod', mode: 'insensitive' } },
              { tokens: { some: { name: { contains: 'prod', mode: 'insensitive' } } } },
            ],
          },
        ],
      });
    });

    it('drops non-String paths (contains is meaningless for enums / DateTime / Boolean)', () => {
      const result = buildWhereClause({
        filterLens: {
          parent: lensFor('User'),
          root: { picks: ['name', 'platformRole', 'createdAt', 'emailVerified'] },
        },
        search: 'aron',
      });
      expect(result).toEqual({
        AND: [{ OR: [{ name: { contains: 'aron', mode: 'insensitive' } }] }],
      });
    });

    it('escapes LIKE metacharacters in the free-text term', () => {
      const result = buildWhereClause({
        filterLens: { parent: lensFor('User'), root: { picks: ['name'] } },
        search: '50%_',
      });
      expect(result).toEqual({
        AND: [{ OR: [{ name: { contains: '50\\%\\_', mode: 'insensitive' } }] }],
      });
    });

    it('emits no OR when every searchable field is non-String', () => {
      const result = buildWhereClause({
        filterLens: { parent: lensFor('User'), root: { picks: ['platformRole', 'createdAt'] } },
        search: 'foo',
      });
      expect(result).toEqual({});
    });

    it('returns empty when there is no search term and no searchFields', () => {
      const result = buildWhereClause({
        filterLens: { parent: lensFor('User'), root: { picks: ['name'] } },
      });
      expect(result).toEqual({});
    });
  });

  describe('searchFields — bare value applies the kind default operator', () => {
    it('String → contains, case-sensitive', () => {
      const result = buildWhereClause({
        filterLens: { parent: lensFor('User'), root: { picks: ['name'] } },
        searchFields: { name: 'aron' },
      });
      expect(result).toEqual({
        AND: [{ name: { contains: 'aron' } }],
      });
    });

    it('enum → equals (no contains, no mode)', () => {
      const result = buildWhereClause({
        filterLens: { parent: lensFor('User'), root: { picks: ['platformRole'] } },
        searchFields: { platformRole: 'superadmin' },
      });
      expect(result).toEqual({
        AND: [{ platformRole: { equals: 'superadmin' } }],
      });
    });

    it('Int → equals, with string coercion to number', () => {
      const result = buildWhereClause({
        filterLens: { parent: lensFor('CronJob'), root: { picks: ['maxAttempts'] } },
        searchFields: { maxAttempts: '3' },
      });
      expect(result).toEqual({ AND: [{ maxAttempts: { equals: 3 } }] });
    });

    it('Boolean → equals, coercing "true" / "false" strings', () => {
      const result = buildWhereClause({
        filterLens: { parent: lensFor('User'), root: { picks: ['emailVerified'] } },
        searchFields: { emailVerified: 'true' },
      });
      expect(result).toEqual({ AND: [{ emailVerified: { equals: true } }] });
    });

    it('DateTime → equals with Date coercion from ISO string', () => {
      const result = buildWhereClause({
        filterLens: { parent: lensFor('User'), root: { picks: ['createdAt'] } },
        searchFields: { createdAt: '2026-05-10T12:00:00Z' },
      });
      const inner = (result as { AND: Array<{ createdAt: { equals: Date } }> }).AND[0].createdAt;
      expect(inner.equals).toBeInstanceOf(Date);
      expect(inner.equals.toISOString()).toBe('2026-05-10T12:00:00.000Z');
    });

    it('DateTime → equals with Date coercion from ms-timestamp string', () => {
      const result = buildWhereClause({
        filterLens: { parent: lensFor('User'), root: { picks: ['createdAt'] } },
        searchFields: { createdAt: '1715353200000' },
      });
      const inner = (result as { AND: Array<{ createdAt: { equals: Date } }> }).AND[0].createdAt;
      expect(inner.equals.getTime()).toBe(1715353200000);
    });

    it('Json bare value throws — requires an operator', () => {
      expect(() =>
        buildWhereClause({
          filterLens: { parent: lensFor('Inquiry'), root: { picks: ['content'] } },
          searchFields: { content: 'anything' },
        }),
      ).toThrow(/requires an operator/);
    });

    it('Json filter builds a Prisma json where (string_contains + path)', () => {
      const where = buildWhereClause({
        filterLens: { parent: lensFor('Inquiry'), root: { picks: ['content'] } },
        searchFields: { content: { path: 'a.b', string_contains: 'x' } },
      });
      expect(JSON.stringify(where)).toContain('"content":{"path":["a","b"],"string_contains":"x"}');
    });

    it('Json bare null → equals AnyNull (db-NULL or json-null)', () => {
      const where = buildWhereClause({
        filterLens: { parent: lensFor('Inquiry'), root: { picks: ['content'] } },
        searchFields: { content: null },
      });
      const inner = (where as { AND: Array<{ content: { equals: unknown } }> }).AND[0].content;
      expect(inner.equals).toBe(Prisma.AnyNull);
    });

    it('Json bare true → equals true (symbol, no operator required)', () => {
      const where = buildWhereClause({
        filterLens: { parent: lensFor('Inquiry'), root: { picks: ['content'] } },
        searchFields: { content: true },
      });
      expect(where).toEqual({ AND: [{ content: { equals: true } }] });
    });

    it('Json bare false → equals false (symbol, no operator required)', () => {
      const where = buildWhereClause({
        filterLens: { parent: lensFor('Inquiry'), root: { picks: ['content'] } },
        searchFields: { content: false },
      });
      expect(where).toEqual({ AND: [{ content: { equals: false } }] });
    });

    it('Json equals operator preserves a boolean value', () => {
      const where = buildWhereClause({
        filterLens: { parent: lensFor('Inquiry'), root: { picks: ['content'] } },
        searchFields: { content: { equals: true } },
      });
      expect(where).toEqual({ AND: [{ content: { equals: true } }] });
    });
  });

  describe('searchFields — explicit operators', () => {
    it('String operators are case-sensitive unless the caller opts in', () => {
      const result = buildWhereClause({
        filterLens: { parent: lensFor('User'), root: { picks: ['name'] } },
        searchFields: { name: { startsWith: 'A' } },
      });
      expect(result).toEqual({
        AND: [{ name: { startsWith: 'A' } }],
      });
    });

    it("keeps an explicit mode: 'insensitive' opt-in", () => {
      const result = buildWhereClause({
        filterLens: { parent: lensFor('User'), root: { picks: ['name'] } },
        searchFields: { name: { startsWith: 'A', mode: 'insensitive' } },
      });
      expect(result).toEqual({
        AND: [{ name: { startsWith: 'A', mode: 'insensitive' } }],
      });
    });

    it('escapes LIKE metacharacters so a pattern operator matches its value literally', () => {
      const result = buildWhereClause({
        filterLens: { parent: lensFor('User'), root: { picks: ['name', 'email'] } },
        searchFields: {
          name: { contains: '50%_off', endsWith: 'a\\b' },
          email: { startsWith: 'x_y' },
        },
      });
      expect(result).toEqual({
        AND: [
          { name: { contains: '50\\%\\_off', endsWith: 'a\\\\b' } },
          { email: { startsWith: 'x\\_y' } },
        ],
      });
    });

    it('escapes an insensitive equality (Prisma compiles it to ILIKE) but not a sensitive one', () => {
      const lens = { parent: lensFor('User'), root: { picks: ['name'] } };
      expect(
        buildWhereClause({
          filterLens: lens,
          searchFields: { name: { equals: '50%', mode: 'insensitive' } },
        }),
      ).toEqual({ AND: [{ name: { equals: '50\\%', mode: 'insensitive' } }] });
      expect(
        buildWhereClause({ filterLens: lens, searchFields: { name: { equals: '50%' } } }),
      ).toEqual({ AND: [{ name: { equals: '50%' } }] });
    });

    it('escapes a bare String value, which defaults to contains', () => {
      const result = buildWhereClause({
        filterLens: { parent: lensFor('User'), root: { picks: ['name'] } },
        searchFields: { name: '50%' },
      });
      expect(result).toEqual({ AND: [{ name: { contains: '50\\%' } }] });
    });

    it("doesn't add mode when caller explicitly passes mode", () => {
      const result = buildWhereClause({
        filterLens: { parent: lensFor('User'), root: { picks: ['name'] } },
        searchFields: { name: { contains: 'A', mode: 'default' } },
      });
      expect(result).toEqual({
        AND: [{ name: { contains: 'A', mode: 'default' } }],
      });
    });

    it("doesn't add mode for String in/notIn (Prisma doesn't support mode on those)", () => {
      const result = buildWhereClause({
        filterLens: { parent: lensFor('User'), root: { picks: ['email'] } },
        searchFields: { email: { in: ['a@x.com', 'b@x.com'] } },
      });
      expect(result).toEqual({
        AND: [{ email: { in: ['a@x.com', 'b@x.com'] } }],
      });
    });

    it("doesn't add mode for enum equals (mode is a String-only Prisma concept)", () => {
      const result = buildWhereClause({
        filterLens: { parent: lensFor('User'), root: { picks: ['platformRole'] } },
        searchFields: { platformRole: { equals: 'superadmin' } },
      });
      expect(result).toEqual({
        AND: [{ platformRole: { equals: 'superadmin' } }],
      });
    });

    it('coerces Int operator values', () => {
      const result = buildWhereClause({
        filterLens: { parent: lensFor('CronJob'), root: { picks: ['maxAttempts'] } },
        searchFields: { maxAttempts: { gte: '5', lt: '10' } },
      });
      expect(result).toEqual({ AND: [{ maxAttempts: { gte: 5, lt: 10 } }] });
    });

    it('coerces DateTime operator values (ISO string and ms-timestamp)', () => {
      const result = buildWhereClause({
        filterLens: { parent: lensFor('User'), root: { picks: ['createdAt'] } },
        searchFields: { createdAt: { gte: '2026-01-01T00:00:00Z', lt: '1735689600000' } },
      });
      const clause = (result as { AND: Array<{ createdAt: { gte: Date; lt: Date } }> }).AND[0]
        .createdAt;
      expect(clause.gte).toBeInstanceOf(Date);
      expect(clause.gte.toISOString()).toBe('2026-01-01T00:00:00.000Z');
      expect(clause.lt.getTime()).toBe(1735689600000);
    });

    it('normalises singleton in value to an array', () => {
      const result = buildWhereClause({
        filterLens: { parent: lensFor('User'), root: { picks: ['platformRole'] } },
        searchFields: { platformRole: { in: 'superadmin' } },
      });
      expect(result).toEqual({
        AND: [{ platformRole: { in: ['superadmin'] } }],
      });
    });

    it('pulls a NULL member out of `in` on a nullable field and ORs it back (Prisma rejects NULL inside in)', () => {
      const result = buildWhereClause({
        filterLens: { parent: lensFor('Contact'), root: { picks: ['deliverability'] } },
        searchFields: { deliverability: { in: ['deliverable', null] } },
      });
      expect(result).toEqual({
        AND: [{ OR: [{ deliverability: { in: ['deliverable'] } }, { deliverability: null }] }],
      });
    });

    it('rejects a NULL member inside `in` on a required field', () => {
      expect(() =>
        buildWhereClause({
          filterLens: { parent: lensFor('User'), root: { picks: ['platformRole'] } },
          searchFields: { platformRole: { in: ['superadmin', null] } },
        }),
      ).toThrow(/does not accept null/);
    });

    it('keeps sibling operators ANDed outside the `in` null-split OR so NULL rows cannot bypass them', () => {
      expect(
        buildWhereClause({
          filterLens: { parent: lensFor('User'), root: { picks: ['name'] } },
          searchFields: { name: { in: ['alice', null], not: null } },
        }),
      ).toEqual({
        AND: [{ OR: [{ name: { in: ['alice'] } }, { name: null }] }, { name: { not: null } }],
      });

      expect(
        buildWhereClause({
          filterLens: { parent: lensFor('User'), root: { picks: ['name'] } },
          searchFields: { name: { in: ['alice', null], startsWith: 'a', mode: 'insensitive' } },
        }),
      ).toEqual({
        AND: [
          { OR: [{ name: { in: ['alice'], mode: 'insensitive' } }, { name: null }] },
          { name: { startsWith: 'a', mode: 'insensitive' } },
        ],
      });
    });

    it('splits a NULL member out of `in` inside nested to-many and to-one relations', () => {
      expect(
        buildWhereClause({
          filterLens: {
            parent: lensFor('Organization'),
            root: { relations: { contacts: { picks: ['label'] } } },
          },
          searchFields: { contacts: { some: { label: { in: ['a', null] } } } },
        }),
      ).toEqual({
        AND: [
          {
            contacts: {
              some: { AND: [{ OR: [{ label: { in: ['a'] } }, { label: null }] }] },
            },
          },
        ],
      });
    });

    it('splits multi-operator list filters into ANDed single-operator clauses without clobbering sibling AND groups', () => {
      const lens = {
        parent: lensFor('EmailTemplate'),
        root: { picks: ['componentSlugs', 'locale'] },
      };
      expect(
        buildWhereClause({
          filterLens: lens,
          searchFields: {
            componentSlugs: { has: 'header', isEmpty: false },
            AND: { 0: { locale: 'en' } },
          },
        }),
      ).toEqual({
        AND: [
          { componentSlugs: { has: 'header' } },
          { componentSlugs: { isEmpty: false } },
          { locale: { contains: 'en' } },
        ],
      });
    });
  });

  describe('searchFields — operator validation per kind', () => {
    it("rejects 'contains' on enum field", () => {
      expect(() =>
        buildWhereClause({
          filterLens: { parent: lensFor('User'), root: { picks: ['platformRole'] } },
          searchFields: { platformRole: { contains: 'super' } },
        }),
      ).toThrow(/Operator 'contains' is not valid for field 'platformRole' \(enum\)/);
    });

    it("rejects 'gt' on String field", () => {
      expect(() =>
        buildWhereClause({
          filterLens: { parent: lensFor('User'), root: { picks: ['name'] } },
          searchFields: { name: { gt: 'a' } },
        }),
      ).toThrow(/Operator 'gt' is not valid for field 'name' \(String\)/);
    });

    it("rejects 'in' on DateTime field", () => {
      expect(() =>
        buildWhereClause({
          filterLens: { parent: lensFor('User'), root: { picks: ['createdAt'] } },
          searchFields: { createdAt: { in: ['2026-01-01'] } },
        }),
      ).toThrow(/Operator 'in' is not valid for field 'createdAt' \(DateTime\)/);
    });

    it("rejects 'contains' on Boolean field", () => {
      expect(() =>
        buildWhereClause({
          filterLens: { parent: lensFor('User'), root: { picks: ['emailVerified'] } },
          searchFields: { emailVerified: { contains: 'tr' } },
        }),
      ).toThrow(/not valid for field 'emailVerified' \(Boolean\)/);
    });
  });

  describe('searchFields — coercion errors', () => {
    it('throws on non-numeric Int input', () => {
      expect(() =>
        buildWhereClause({
          filterLens: { parent: lensFor('CronJob'), root: { picks: ['maxAttempts'] } },
          searchFields: { maxAttempts: 'abc' },
        }),
      ).toThrow(/Cannot coerce/);
    });

    it("throws on Boolean inputs that aren't true/false strings", () => {
      expect(() =>
        buildWhereClause({
          filterLens: { parent: lensFor('User'), root: { picks: ['emailVerified'] } },
          searchFields: { emailVerified: 'yes' },
        }),
      ).toThrow(/Cannot coerce/);
    });

    it('throws on garbage DateTime input', () => {
      expect(() =>
        buildWhereClause({
          filterLens: { parent: lensFor('User'), root: { picks: ['createdAt'] } },
          searchFields: { createdAt: 'not-a-date' },
        }),
      ).toThrow(/Cannot coerce/);
    });
  });

  describe('picks whitelist', () => {
    it('throws when a field is not in picks', () => {
      expect(() =>
        buildWhereClause({
          filterLens: { parent: lensFor('User'), root: { picks: ['name'] } },
          searchFields: { name: 'aron', password: 'secret' },
        }),
      ).toThrow(/'password' is not searchable/);
    });

    it('throws on invalid path notation', () => {
      expect(() =>
        buildWhereClause({
          filterLens: { parent: lensFor('User'), root: { picks: ['name'] } },
          searchFields: { 'bad path!': 'x' },
        }),
      ).toThrow(/Invalid search field|not searchable/);
    });
  });

  describe('relation operators (some / every / none / is / isNot)', () => {
    it('threads through `some` filter into a to-many relation', () => {
      const result = buildWhereClause({
        filterLens: {
          parent: lensFor('User'),
          root: { relations: { tokens: { picks: ['name'] } } },
        },
        searchFields: { tokens: { some: { name: 'tok-prod' } } },
      });
      expect(result).toEqual({
        AND: [{ tokens: { some: { name: { contains: 'tok-prod' } } } }],
      });
    });

    it('threads through `every` with kind-aware coercion on the nested field', () => {
      const result = buildWhereClause({
        filterLens: {
          parent: lensFor('User'),
          root: { relations: { tokens: { picks: ['isActive'] } } },
        },
        searchFields: { tokens: { every: { isActive: 'true' } } },
      });
      expect(result).toEqual({
        AND: [{ tokens: { every: { isActive: { equals: true } } } }],
      });
    });

    it.each([
      ['an operator of the field beside it', { similar: 'Phil', some: { name: 'x' } }],
      ['a relation operator without conditions', { some: 'bad' }],
      ['both, on a plain field', { similar: 'Phil', some: 'bad' }],
    ])('refuses %s instead of dropping the filter', (_, tokens) => {
      const root = { picks: ['name'], relations: { tokens: { picks: ['name'] } } };
      for (const field of ['tokens', 'name'])
        expect(() =>
          buildWhereClause({
            filterLens: { parent: lensFor('User'), root },
            searchFields: { [field]: tokens },
            skipFieldValidation: true,
          }),
        ).toThrow(/Unknown relation operator|requires nested field filters|is not valid for field/);
    });

    it('keeps a nullable list case-insensitive beside another operator', () => {
      const insensitive = { mode: 'insensitive' };
      expect(
        buildWhereClause({
          filterLens: { parent: lensFor('User'), root: { picks: ['name'] } },
          searchFields: { name: { in: ['alice', null], startsWith: 'a', ...insensitive } },
        }),
      ).toEqual({
        AND: [
          { OR: [{ name: { in: ['alice'], ...insensitive } }, { name: null }] },
          { name: { startsWith: 'a', ...insensitive } },
        ],
      });
    });

    it('rejects non-whitelisted relation paths', () => {
      expect(() =>
        buildWhereClause({
          filterLens: { parent: lensFor('User'), root: { picks: ['email'] } },
          searchFields: { tokens: { some: { name: 'x' } } },
        }),
      ).toThrow(/'tokens' is not searchable/);
    });

    it('enforces to-many vs to-one relation cardinality with HTTP 400', () => {
      const orgLens = {
        parent: lensFor('Organization'),
        root: { relations: { contacts: { picks: ['label'] } } },
      };
      expect(() =>
        buildWhereClause({ filterLens: orgLens, searchFields: { contacts: { label: 'x' } } }),
      ).toThrow(/To-many relation 'contacts' requires a relation operator/);
      expect(() =>
        buildWhereClause({
          filterLens: orgLens,
          searchFields: { contacts: { is: { label: 'x' } } },
        }),
      ).toThrow(/Relation operator 'is' is not valid on to-many relation 'contacts'/);

      const orgUserLens = {
        parent: lensFor('OrganizationUser'),
        root: { relations: { user: { picks: ['name'] } } },
      };
      expect(() =>
        buildWhereClause({
          filterLens: orgUserLens,
          searchFields: { user: { some: { name: 'alice' } } },
        }),
      ).toThrow(/Relation operator 'some' is not valid on to-one relation 'user'/);
    });
  });

  describe('skipFieldValidation (superadmin bypass)', () => {
    it('allows fields not in picks when bypass is on', () => {
      const result = buildWhereClause({
        filterLens: { parent: lensFor('User'), root: { picks: [] } },
        searchFields: { name: 'aron', platformRole: 'user' },
        skipFieldValidation: true,
      });
      expect(result).toEqual({
        AND: [{ name: { contains: 'aron' } }, { platformRole: { equals: 'user' } }],
      });
    });

    it("still validates operators per kind — bypass doesn't loosen kind rules", () => {
      expect(() =>
        buildWhereClause({
          filterLens: { parent: lensFor('User'), root: { picks: [] } },
          searchFields: { platformRole: { contains: 'super' } },
          skipFieldValidation: true,
        }),
      ).toThrow(/Operator 'contains' is not valid for field 'platformRole'/);
    });

    it('passes through fields that do not resolve in the schema (synthetic / dynamic paths)', () => {
      const result = buildWhereClause({
        filterLens: { parent: lensFor('User'), root: { picks: [] } },
        searchFields: { _customField: 'anything' },
        skipFieldValidation: true,
      });
      expect(result).toEqual({ AND: [{ _customField: 'anything' }] });
    });
  });

  describe('filters + orNullFields', () => {
    it('combines pre-built filters with search', () => {
      const result = buildWhereClause({
        filterLens: { parent: lensFor('User'), root: { picks: ['name'] } },
        search: 'aron',
        filters: { deletedAt: null },
      });
      expect(result).toEqual({
        deletedAt: null,
        AND: [{ OR: [{ name: { contains: 'aron', mode: 'insensitive' } }] }],
      });
    });

    it('widens orNullFields to OR null', () => {
      const result = buildWhereClause({
        filterLens: { parent: lensFor('User'), root: { picks: ['name'] } },
        searchFields: { name: 'aron' },
        orNullFields: ['name'],
      });
      expect(result).toEqual({
        AND: [{ OR: [{ name: { contains: 'aron' } }, { name: null }] }],
      });
    });
  });

  describe('edge cases', () => {
    it('rejects array values without an operator', () => {
      expect(() =>
        buildWhereClause({
          filterLens: { parent: lensFor('User'), root: { picks: ['name'] } },
          searchFields: { name: ['a', 'b'] },
        }),
      ).toThrow(/does not support array values without an operator/);
    });

    it('rejects nesting deeper than 10 levels', () => {
      let nested: Record<string, unknown> = { value: 'leaf' };
      for (let i = 0; i < 11; i += 1) nested = { wrap: nested };
      expect(() =>
        buildWhereClause({
          filterLens: { parent: lensFor('User'), root: { picks: ['wrap'] } },
          searchFields: nested as never,
          skipFieldValidation: true,
        }),
      ).toThrow(/Search query nesting too deep/);
    });
  });

  describe('narrowing wheres (applyFilterLensWheresToPrismaWhere owns them all)', () => {
    it('composes no narrowing wheres — root and relation wheres are applied by applyFilterLensWheresToPrismaWhere in paginate', () => {
      const result = buildWhereClause({
        filterLens: {
          parent: lensFor('User'),
          root: {
            picks: ['name'],
            where: { field: 'platformRole', operator: 'equals', value: 'superadmin' },
            relations: {
              tokens: {
                picks: ['name'],
                where: { field: 'isActive', operator: 'equals', value: true },
              },
            },
          },
        },
      });
      expect(result).toEqual({});
    });
  });

  describe('soft-delete pass-through (injection lives in paginate)', () => {
    it('does not inject deletedAt — a bare lens produces no conditions', () => {
      const result = buildWhereClause({
        filterLens: { parent: lensFor('User'), root: { picks: ['name'] } },
      });
      expect(result).toEqual({});
    });

    it('a root deletedAt lens where is applyFilterLensWheresToPrismaWhere business too — nothing composes here', () => {
      const result = buildWhereClause({
        filterLens: {
          parent: lensFor('User'),
          root: { picks: [], where: { field: 'deletedAt', operator: 'notEquals', value: null } },
        },
      });
      expect(result).toEqual({});
    });

    it('a lens can accept a deletedAt filter while the database controls visibility', () => {
      const result = buildWhereClause({
        filterLens: { parent: lensFor('User'), root: { picks: ['deletedAt'] } },
        searchFields: { deletedAt: { not: null } },
      });
      expect(result).toEqual({ AND: [{ deletedAt: { not: null } }] });
    });
  });
  describe('searchPaths — restricting the global fan-out', () => {
    const WITH_TO_MANY = {
      parent: lensFor('User'),
      root: { picks: ['name', 'email'], relations: { tokens: { picks: ['name'] } } },
    };

    it('restricts the global search fan-out to the given subset, in caller order', () => {
      const result = buildWhereClause({
        filterLens: WITH_TO_MANY,
        search: 'greg',
        searchPaths: ['name', 'email'],
      });
      expect(result).toEqual({
        AND: [
          {
            OR: [
              { name: { contains: 'greg', mode: 'insensitive' } },
              { email: { contains: 'greg', mode: 'insensitive' } },
            ],
          },
        ],
      });
    });

    it('leaves explicit searchFields on the full lens whitelist, so relation filters still work', () => {
      const result = buildWhereClause({
        filterLens: WITH_TO_MANY,
        search: 'greg',
        searchPaths: ['name'],
        searchFields: { tokens: { some: { name: 'tok-a' } } },
      });
      expect(result).toEqual({
        AND: [
          { OR: [{ name: { contains: 'greg', mode: 'insensitive' } }] },
          { tokens: { some: { name: { contains: 'tok-a' } } } },
        ],
      });
    });

    it('an empty searchPaths disables free-text search entirely', () => {
      expect(
        buildWhereClause({ filterLens: WITH_TO_MANY, search: 'greg', searchPaths: [] }),
      ).toEqual({});
    });

    it('throws 500 (route-author bug, not a client 400) on a path outside the lens', () => {
      expect(() =>
        buildWhereClause({ filterLens: WITH_TO_MANY, search: 'greg', searchPaths: ['nope'] }),
      ).toThrow("searchPaths entry 'nope' is not a searchable path of the User lens");
      try {
        buildWhereClause({ filterLens: WITH_TO_MANY, search: 'greg', searchPaths: ['nope'] });
      } catch (err) {
        expect((err as { status: number }).status).toBe(500);
      }
    });

    it('validates searchPaths even without a search term, so lens drift fails on every request', () => {
      expect(() => buildWhereClause({ filterLens: WITH_TO_MANY, searchPaths: ['nope'] })).toThrow(
        "searchPaths entry 'nope' is not a searchable path of the User lens",
      );
    });
  });

  describe('AND / OR combinators (clause groups)', () => {
    const TOKENS = {
      parent: lensFor('User'),
      root: { relations: { tokens: { picks: ['name'] } } },
    };

    it('emits one independent relation block per indexed child', () => {
      const result = buildWhereClause({
        filterLens: TOKENS,
        searchFields: {
          AND: {
            0: { tokens: { some: { name: 'tok-a' } } },
            1: { tokens: { some: { name: 'tok-b' } } },
          },
        },
      });
      // Two blocks, not one merged `some` — a single row cannot carry both names, so the merged
      // form matches nothing where the grouped form matches a user holding two tokens.
      expect(result).toEqual({
        AND: [
          { tokens: { some: { name: { contains: 'tok-a' } } } },
          { tokens: { some: { name: { contains: 'tok-b' } } } },
        ],
      });
    });

    it('orders children by index, not by key insertion', () => {
      const result = buildWhereClause({
        filterLens: { parent: lensFor('User'), root: { picks: ['name'] } },
        searchFields: { AND: { 10: { name: 'ten' }, 2: { name: 'two' } } },
      });
      expect(result).toEqual({
        AND: [{ name: { contains: 'two' } }, { name: { contains: 'ten' } }],
      });
    });

    it('accepts a combinator nested under a relation, keeping the relation prefix', () => {
      const result = buildWhereClause({
        filterLens: TOKENS,
        searchFields: { tokens: { some: { AND: { 0: { name: 'tok-a' }, 1: { name: 'tok-b' } } } } },
      });
      expect(result).toEqual({
        AND: [
          {
            tokens: {
              some: {
                AND: [{ name: { contains: 'tok-a' } }, { name: { contains: 'tok-b' } }],
              },
            },
          },
        ],
      });
    });

    it('flattens a combinator nested directly inside another (AND is associative)', () => {
      const result = buildWhereClause({
        filterLens: { parent: lensFor('User'), root: { picks: ['name'] } },
        searchFields: { AND: { 0: { AND: { 0: { name: 'aron' } } } } },
      });
      expect(result).toEqual({ AND: [{ name: { contains: 'aron' } }] });
    });

    it('still enforces the whitelist inside a child', () => {
      expect(() =>
        buildWhereClause({
          filterLens: { parent: lensFor('User'), root: { picks: ['name'] } },
          searchFields: { AND: { 0: { nope: 'x' } } },
        }),
      ).toThrow(/not searchable/);
    });

    it('400s when children are not indexed', () => {
      expect(() =>
        buildWhereClause({
          filterLens: { parent: lensFor('User'), root: { picks: ['name'] } },
          searchFields: { AND: { name: 'x' } },
        }),
      ).toThrow(/requires indexed children/);
    });

    it('400s past the group cap rather than issuing unbounded subqueries', () => {
      const tooMany = Object.fromEntries(
        Array.from({ length: 26 }, (_, i) => [String(i), { name: `n${i}` }]),
      );
      expect(() =>
        buildWhereClause({
          filterLens: { parent: lensFor('User'), root: { picks: ['name'] } },
          searchFields: { AND: tooMany },
        }),
      ).toThrow(/at most 25 groups/);
    });

    it('leaves a query with no combinator untouched', () => {
      const result = buildWhereClause({
        filterLens: TOKENS,
        searchFields: { tokens: { some: { name: 'tok-prod' } } },
      });
      expect(result).toEqual({
        AND: [{ tokens: { some: { name: { contains: 'tok-prod' } } } }],
      });
    });

    it('keeps OR as one union condition instead of flattening it into the enclosing AND', () => {
      const result = buildWhereClause({
        filterLens: { parent: lensFor('User'), root: { picks: ['name', 'email'] } },
        searchFields: { OR: { 0: { name: 'aron' }, 1: { email: 'phil@x.com' } } },
      });
      // Flattened, these two would land side by side in the outer AND and the query would
      // demand BOTH — an intersection where the caller asked for a union.
      expect(result).toEqual({
        AND: [
          {
            OR: [{ name: { contains: 'aron' } }, { email: { contains: 'phil@x.com' } }],
          },
        ],
      });
    });

    it('ANDs the leaves inside a single OR arm', () => {
      const result = buildWhereClause({
        filterLens: { parent: lensFor('User'), root: { picks: ['name', 'email'] } },
        searchFields: { OR: { 0: { name: 'aron', email: 'aron@x.com' }, 1: { name: 'phil' } } },
      });
      expect(result).toEqual({
        AND: [
          {
            OR: [
              {
                AND: [{ name: { contains: 'aron' } }, { email: { contains: 'aron@x.com' } }],
              },
              { name: { contains: 'phil' } },
            ],
          },
        ],
      });
    });

    it('nests OR inside AND', () => {
      const result = buildWhereClause({
        filterLens: { parent: lensFor('User'), root: { picks: ['name', 'email'] } },
        searchFields: {
          AND: { 0: { email: 'x@y.com' }, 1: { OR: { 0: { name: 'aron' }, 1: { name: 'phil' } } } },
        },
      });
      expect(result).toEqual({
        AND: [
          { email: { contains: 'x@y.com' } },
          {
            OR: [{ name: { contains: 'aron' } }, { name: { contains: 'phil' } }],
          },
        ],
      });
    });

    it('flattens an AND nested inside an OR arm into that arm', () => {
      const result = buildWhereClause({
        filterLens: { parent: lensFor('User'), root: { picks: ['name', 'email'] } },
        searchFields: {
          OR: {
            0: { AND: { 0: { name: 'aron' }, 1: { email: 'aron@x.com' } } },
            1: { name: 'phil' },
          },
        },
      });
      expect(result).toEqual({
        AND: [
          {
            OR: [
              {
                AND: [{ name: { contains: 'aron' } }, { email: { contains: 'aron@x.com' } }],
              },
              { name: { contains: 'phil' } },
            ],
          },
        ],
      });
    });

    it('splits a NULL member out of `in` inside an OR arm', () => {
      const result = buildWhereClause({
        filterLens: { parent: lensFor('Contact'), root: { picks: ['deliverability'] } },
        searchFields: { OR: { 0: { deliverability: { in: ['deliverable', null] } } } },
      });
      // The inner OR is the null-split; the outer one is the arm. Pushed raw the arm would
      // emit `in: ['deliverable', null]`, which Prisma rejects for a typed array.
      expect(result).toEqual({
        AND: [
          {
            OR: [{ OR: [{ deliverability: { in: ['deliverable'] } }, { deliverability: null }] }],
          },
        ],
      });
    });

    it('still enforces the whitelist inside an OR arm', () => {
      expect(() =>
        buildWhereClause({
          filterLens: { parent: lensFor('User'), root: { picks: ['name'] } },
          searchFields: { OR: { 0: { nope: 'x' } } },
        }),
      ).toThrow(/not searchable/);
    });

    it('names OR in the indexed-children error', () => {
      expect(() =>
        buildWhereClause({
          filterLens: { parent: lensFor('User'), root: { picks: ['name'] } },
          searchFields: { OR: 'aron' },
        }),
      ).toThrow(/'OR' requires indexed children/);
    });

    it('hands an OR nested under a relation to Prisma as-is', () => {
      const result = buildWhereClause({
        filterLens: TOKENS,
        searchFields: { tokens: { some: { OR: { 0: { name: 'tok-a' }, 1: { name: 'tok-b' } } } } },
      });
      expect(result).toEqual({
        AND: [
          {
            tokens: {
              some: {
                OR: [{ name: { contains: 'tok-a' } }, { name: { contains: 'tok-b' } }],
              },
            },
          },
        ],
      });
    });

    it('splits a NULL member out of `in` inside an AND group, as it does at the top level', () => {
      const result = buildWhereClause({
        filterLens: { parent: lensFor('Contact'), root: { picks: ['deliverability'] } },
        searchFields: { AND: { 0: { deliverability: { in: ['deliverable', null] } } } },
      });
      expect(result).toEqual({
        AND: [{ OR: [{ deliverability: { in: ['deliverable'] } }, { deliverability: null }] }],
      });
    });

    it('applies orNullFields inside an AND group', () => {
      const result = buildWhereClause({
        filterLens: { parent: lensFor('User'), root: { picks: ['name'] } },
        searchFields: { AND: { 0: { name: 'aron' } } },
        orNullFields: ['name'],
      });
      expect(result).toEqual({
        AND: [{ OR: [{ name: { contains: 'aron' } }, { name: null }] }],
      });
    });

    it('400s on a scalar combinator value', () => {
      expect(() =>
        buildWhereClause({
          filterLens: { parent: lensFor('User'), root: { picks: ['name'] } },
          searchFields: { AND: 'aron' },
        }),
      ).toThrow(/requires indexed children/);
    });

    it('accepts sparse indices', () => {
      const result = buildWhereClause({
        filterLens: { parent: lensFor('User'), root: { picks: ['name', 'email'] } },
        searchFields: { AND: { 0: { name: 'aron' }, 5: { email: 'aron@x.com' } } },
      });
      expect(result).toEqual({
        AND: [{ name: { contains: 'aron' } }, { email: { contains: 'aron@x.com' } }],
      });
    });
  });

  describe('trigram operators on trigram-indexed columns', () => {
    const TRIGRAM_LENS: LensNarrowing = {
      parent: lensFor('User'),
      root: {
        picks: ['name', 'email', 'image'],
        relations: {
          contacts: { picks: ['valueKey', 'subtype'] },
        },
      },
    };

    it('lists similar and wordSimilar as valid operators of a trigram-indexed column', () => {
      expect(() =>
        buildWhereClause({
          filterLens: TRIGRAM_LENS,
          searchFields: { name: { gt: 'Alxander' } },
        }),
      ).toThrow(/Operator 'gt' is not valid for field 'name'.*Valid:.*similar, wordSimilar/);
    });

    it('rejects trigram operators on columns with no trigram index, even for superadmin', () => {
      expect(() =>
        buildWhereClause({
          filterLens: TRIGRAM_LENS,
          searchFields: { image: { wordSimilar: 'Phil' } },
          skipFieldValidation: true,
        }),
      ).toThrow(/Operator 'wordSimilar' is not valid for field 'image'/);
      expect(() =>
        buildWhereClause({
          filterLens: TRIGRAM_LENS,
          searchFields: { contacts: { some: { subtype: { wordSimilar: 'Work' } } } },
          skipFieldValidation: true,
        }),
      ).toThrow(/Operator 'wordSimilar' is not valid for field 'contacts\.subtype'/);
    });

    it('compiles trigram operators on root fields, relations, combinators, orNullFields, and combined filters', () => {
      const rootResult = buildWhereClause({
        filterLens: TRIGRAM_LENS,
        searchFields: { name: { wordSimilar: 'Alxander' } },
      });
      expect(fingerprintRawWhereLeaves(rootResult)).toEqual(
        fingerprintRawWhereLeaves({
          AND: [{ name: trigramFieldFilter('User', 'name', 'wordSimilar', 'Alxander') }],
        }),
      );

      const relationResult = buildWhereClause({
        filterLens: TRIGRAM_LENS,
        searchFields: {
          contacts: { some: { valueKey: { similar: 'phil@example.com', not: 'blocked' } } },
        },
      });
      expect(fingerprintRawWhereLeaves(relationResult)).toEqual(
        fingerprintRawWhereLeaves({
          AND: [
            {
              contacts: {
                some: {
                  AND: [
                    {
                      valueKey: trigramFieldFilter(
                        'Contact',
                        'valueKey',
                        'similar',
                        'phil@example.com',
                      ),
                    },
                  ],
                  valueKey: { not: 'blocked' },
                },
              },
            },
          ],
        }),
      );

      const combinedWithNullIn = buildWhereClause({
        filterLens: TRIGRAM_LENS,
        searchFields: { name: { wordSimilar: 'Alxander', in: ['Bob', null] } },
      });
      expect(fingerprintRawWhereLeaves(combinedWithNullIn)).toEqual(
        fingerprintRawWhereLeaves({
          AND: [
            { name: trigramFieldFilter('User', 'name', 'wordSimilar', 'Alxander') },
            { OR: [{ name: { in: ['Bob'] } }, { name: null }] },
          ],
        }),
      );

      // Inside OR combinator + orNullFields
      const orAndOrNull = buildWhereClause({
        filterLens: TRIGRAM_LENS,
        searchFields: {
          OR: {
            0: { name: { wordSimilar: 'Alxander', not: 'Admin' } },
            1: { email: { contains: 'phil' } },
          },
        },
        orNullFields: ['name'],
      });
      expect(fingerprintRawWhereLeaves(orAndOrNull)).toEqual(
        fingerprintRawWhereLeaves({
          AND: [
            {
              OR: [
                {
                  AND: [
                    {
                      OR: [
                        { name: trigramFieldFilter('User', 'name', 'wordSimilar', 'Alxander') },
                        { name: null },
                      ],
                    },
                    { OR: [{ name: { not: 'Admin' } }, { name: null }] },
                  ],
                },
                { email: { contains: 'phil' } },
              ],
            },
          ],
        }),
      );
    });

    it('resolves nothing below an unknown path, even a name the root model has', () => {
      const build = (searchFields: BracketQueryRecord) =>
        buildWhereClause({ filterLens: TRIGRAM_LENS, searchFields, skipFieldValidation: true });
      const unknownPath = { bogus: { name: { contains: 'a%' } } };
      expect(build(unknownPath)).toEqual({ AND: [unknownPath] });
      expect(() => build({ bogus: { name: { equals: { $field: 'email' } } } })).toThrow(
        /unknown field 'bogus.name'/,
      );
    });

    it('rejects unknown sibling keys, non-insensitive mode, reserved capability tokens, empty/overlong terms, and a second trigram filter anywhere in the request with 400', () => {
      const expect400 = (fn: () => unknown, pattern: RegExp) => {
        try {
          fn();
          throw new Error('Expected 400 error');
        } catch (err) {
          expect((err as { status?: number }).status).toBe(400);
          expect((err as Error).message).toMatch(pattern);
        }
      };

      expect400(
        () =>
          buildWhereClause({
            filterLens: TRIGRAM_LENS,
            searchFields: { name: { wordSimilar: 'Phil', bogusKey: 'x' } },
          }),
        /Operator 'bogusKey' is not valid for field 'name'/,
      );

      expect400(
        () =>
          buildWhereClause({
            filterLens: TRIGRAM_LENS,
            searchFields: { name: { wordSimilar: 'Phil', mode: 'default' } },
          }),
        /always case-insensitive/,
      );

      expect(() =>
        buildWhereClause({
          filterLens: TRIGRAM_LENS,
          searchFields: {
            name: { wordSimilar: '__prw_cap_00000000-0000-4000-8000-000000000001' },
          },
        }),
      ).toThrow(RawWhereError);
      try {
        buildWhereClause({
          filterLens: TRIGRAM_LENS,
          searchFields: {
            name: { wordSimilar: '__prw_cap_00000000-0000-4000-8000-000000000001' },
          },
        });
      } catch (err) {
        expect(err).toBeInstanceOf(RawWhereError);
        expect((err as RawWhereError).code).toBe('invalid_value');
      }

      expect400(
        () =>
          buildWhereClause({
            filterLens: TRIGRAM_LENS,
            searchFields: { name: { wordSimilar: '   ' } },
          }),
        /takes a string of 1 to 50 characters/,
      );

      expect400(
        () =>
          buildWhereClause({
            filterLens: TRIGRAM_LENS,
            searchFields: { name: { wordSimilar: 'a'.repeat(51) } },
          }),
        /takes a string of 1 to 50 characters/,
      );

      for (const searchFields of [
        { name: { wordSimilar: 'Phil', similar: 'Phil' } },
        { OR: { 0: { name: { wordSimilar: 'Phil' } }, 1: { email: { similar: 'phil' } } } },
        { name: { similar: 'Phil' }, contacts: { some: { valueKey: { similar: 'phil' } } } },
      ]) {
        expect400(
          () => buildWhereClause({ filterLens: TRIGRAM_LENS, searchFields }),
          /Too many trigram similarity filters: a request may hold 1/,
        );
      }
    });
  });

  describe('field references ([@])', () => {
    it('compiles equals, lt, lte, gt, gte to prisma.<model>.fields.<field>', () => {
      const filterLens = {
        parent: lensFor('Contact'),
        root: { picks: ['label', 'valueKey', 'createdAt', 'updatedAt'] },
      };
      expect(
        buildWhereClause({
          filterLens,
          searchFields: {
            label: { equals: { $field: 'valueKey' } },
            updatedAt: { gt: { $field: 'createdAt' } },
          },
        }),
      ).toEqual({
        AND: [
          { label: { equals: db.contact.fields.valueKey } },
          { updatedAt: { gt: db.contact.fields.createdAt } },
        ],
      });
    });

    it('compiles `not` to nested `{ not: { equals: fields.<field> } }`', () => {
      const result = buildWhereClause({
        filterLens: {
          parent: lensFor('Contact'),
          root: { picks: ['label', 'valueKey'] },
        },
        searchFields: { label: { not: { $field: 'valueKey' } } },
      });
      expect(result).toEqual({
        AND: [{ label: { not: { equals: db.contact.fields.valueKey } } }],
      });
    });

    it('resolves field references inside nested to-one, to-many, and combinator hops', () => {
      const filterLens = {
        parent: lensFor('User'),
        root: {
          picks: ['name'],
          relations: {
            tokens: { picks: ['createdAt', 'expiresAt'] },
            organizationUsers: {
              picks: ['role'],
              relations: { organization: { picks: ['createdAt', 'updatedAt'] } },
            },
          },
        },
      };
      expect(
        buildWhereClause({
          filterLens,
          searchFields: {
            tokens: { some: { expiresAt: { gt: { $field: 'createdAt' } } } },
            organizationUsers: {
              some: { organization: { updatedAt: { gte: { $field: 'createdAt' } } } },
            },
          },
        }),
      ).toEqual({
        AND: [
          { tokens: { some: { expiresAt: { gt: db.token.fields.createdAt } } } },
          {
            organizationUsers: {
              some: { organization: { updatedAt: { gte: db.organization.fields.createdAt } } },
            },
          },
        ],
      });
    });

    it('unwraps 1-hop single-column forward FK when the resolved FK field is searchable', () => {
      const result = buildWhereClause({
        filterLens: {
          parent: lensFor('Contact'),
          root: { picks: ['id', 'organizationId'] },
        },
        searchFields: { id: { not: { $field: 'organization.id' } } },
      });
      expect(result).toEqual({
        AND: [{ id: { not: { equals: db.contact.fields.organizationId } } }],
      });
    });

    it('refuses forward-FK unwrap when the resolved FK field is not searchable without leaking the FK name', () => {
      expect(() =>
        buildWhereClause({
          filterLens: {
            parent: lensFor('Contact'),
            root: {
              picks: ['id'],
              relations: {
                organization: {
                  picks: ['id'],
                  where: { field: 'name', operator: 'equals', value: 'Allowed' },
                },
              },
            },
          },
          searchFields: { id: { equals: { $field: 'organization.id' } } },
        }),
      ).toThrow(/Field reference 'organization\.id' crosses out of Contact/);
    });

    it('supports same-type enum field references without rejecting them as invalid enum literals', () => {
      const result = buildWhereClause({
        filterLens: {
          parent: lensFor('Inquiry'),
          root: { picks: ['sourceModel', 'targetModel'] },
        },
        searchFields: { sourceModel: { equals: { $field: 'targetModel' } } },
      });
      expect(result).toEqual({
        AND: [{ sourceModel: { equals: db.inquiry.fields.targetModel } }],
      });
    });

    it('names both enum types when rejecting mismatched enum field references', () => {
      expect(() =>
        buildWhereClause({
          filterLens: {
            parent: lensFor('Contact'),
            root: { picks: ['type', 'ownerModel'] },
          },
          searchFields: { type: { equals: { $field: 'ownerModel' } } },
        }),
      ).toThrow(/enum ContactOwnerModel.*enum ContactType/);
    });

    it('refuses non-searchable targets, cross-model paths, type mismatches, bare field references, pattern/array operators, mode, Json, empty filter objects, unknown sibling keys, relation-operator field references, dotted keys, and malformed objects', () => {
      const contactLens = {
        parent: lensFor('Contact'),
        root: {
          picks: ['id', 'label', 'valueKey', 'createdAt', 'permissionRules'],
          relations: { organization: { picks: ['name', 'id', 'updatedAt'] } },
        },
      };

      // Non-searchable target (hidden field not in picks)
      expect(() =>
        buildWhereClause({
          filterLens: contactLens,
          searchFields: { label: { equals: { $field: 'subtype' } } },
        }),
      ).toThrow(/Field 'subtype' is not searchable/);

      // Cross-model path
      expect(() =>
        buildWhereClause({
          filterLens: contactLens,
          searchFields: { label: { equals: { $field: 'organization.name' } } },
        }),
      ).toThrow(/crosses out of Contact/);

      // Deep dotted path (a.b.c)
      expect(() =>
        buildWhereClause({
          filterLens: contactLens,
          searchFields: { label: { equals: { $field: 'organization.parent.name' } } },
        }),
      ).toThrow(/crosses out of Contact/);

      // Type mismatch (String vs DateTime)
      expect(() =>
        buildWhereClause({
          filterLens: contactLens,
          searchFields: { label: { equals: { $field: 'createdAt' } } },
        }),
      ).toThrow(/does not match/);

      // Bare field reference (no operator)
      expect(() =>
        buildWhereClause({
          filterLens: contactLens,
          searchFields: { label: { $field: 'valueKey' } },
        }),
      ).toThrow(/requires an explicit operator/);

      // Pattern operator (`contains`)
      expect(() =>
        buildWhereClause({
          filterLens: contactLens,
          searchFields: { label: { contains: { $field: 'valueKey' } } },
        }),
      ).toThrow(/does not support field references/);

      // Array operator (`in`)
      expect(() =>
        buildWhereClause({
          filterLens: contactLens,
          searchFields: { label: { in: [{ $field: 'valueKey' }] } },
        }),
      ).toThrow(/expects scalar values/);

      // Case-insensitive mode beside field reference
      expect(() =>
        buildWhereClause({
          filterLens: contactLens,
          searchFields: { label: { equals: { $field: 'valueKey' }, mode: 'insensitive' } },
        }),
      ).toThrow(/does not support 'mode'/);

      // Unknown non-operator sibling key carrying a field reference
      expect(() =>
        buildWhereClause({
          filterLens: contactLens,
          searchFields: { label: { equals: 'foo', bogus: { $field: 'valueKey' } } },
        }),
      ).toThrow(/Operator 'bogus' is not valid/);

      // Malformed { $field } token
      expect(() =>
        buildWhereClause({
          filterLens: contactLens,
          searchFields: { label: { equals: { $field: 'bad value' } } },
        }),
      ).toThrow(/Invalid field reference/);

      // Field reference directly under a relation operator (must 400, never fail open)
      expect(() =>
        buildWhereClause({
          filterLens: {
            parent: lensFor('User'),
            root: { picks: ['name'], relations: { tokens: { picks: ['createdAt'] } } },
          },
          searchFields: { tokens: { some: { $field: 'createdAt' } } },
        }),
      ).toThrow(/requires nested field filters/);

      // Dotted top-level key must 400 instead of resolving against the wrong model
      expect(() =>
        buildWhereClause({
          filterLens: contactLens,
          searchFields: { 'organization.updatedAt': { gt: { $field: 'createdAt' } } },
        }),
      ).toThrow(/Invalid search field/);

      // Json field (top-level and nested inside a Json filter object)
      expect(() =>
        buildWhereClause({
          filterLens: contactLens,
          searchFields: { permissionRules: { equals: { $field: 'label' } } },
        }),
      ).toThrow(/does not support field references/);

      expect(() =>
        buildWhereClause({
          filterLens: contactLens,
          searchFields: { permissionRules: { equals: { nested: { $field: 'label' } } } },
        }),
      ).toThrow(/does not support field references/);

      // Empty filter object (must 400, never fail open)
      expect(() =>
        buildWhereClause({
          filterLens: contactLens,
          searchFields: { label: {} },
        }),
      ).toThrow(/cannot be empty/);

      // Invalid mode value or mode on non-String field
      expect(() =>
        buildWhereClause({
          filterLens: contactLens,
          searchFields: { label: { equals: 'foo', mode: 'bogus' } },
        }),
      ).toThrow(/Invalid 'mode' value 'bogus'/);

      expect(() =>
        buildWhereClause({
          filterLens: contactLens,
          searchFields: { createdAt: { equals: '2026-01-01T00:00:00Z', mode: 'insensitive' } },
        }),
      ).toThrow(/Operator 'mode' is not valid/);
    });

    it('still enforces type and same-model validation when skipFieldValidation (superadmin) is true', () => {
      const contactLens = {
        parent: lensFor('Contact'),
        root: { picks: [] },
      };

      expect(
        buildWhereClause({
          filterLens: contactLens,
          skipFieldValidation: true,
          searchFields: { label: { equals: { $field: 'valueKey' } } },
        }),
      ).toEqual({
        AND: [{ label: { equals: db.contact.fields.valueKey } }],
      });

      expect(() =>
        buildWhereClause({
          filterLens: contactLens,
          skipFieldValidation: true,
          searchFields: { label: { equals: { $field: 'createdAt' } } },
        }),
      ).toThrow(/does not match/);

      expect(() =>
        buildWhereClause({
          filterLens: contactLens,
          skipFieldValidation: true,
          searchFields: { ghostField: { equals: { $field: 'label' } } },
        }),
      ).toThrow(/unknown field 'ghostField'/);

      expect(() =>
        buildWhereClause({
          filterLens: contactLens,
          skipFieldValidation: true,
          searchFields: { label: { is: { some: { equals: { $field: 'valueKey' } } } } },
        }),
      ).toThrow(/Operator 'is' is not valid for field 'label' \(String\)/);

      expect(() =>
        buildWhereClause({
          filterLens: contactLens,
          skipFieldValidation: true,
          searchFields: { label: { some: { foo: 'bar' } } },
        }),
      ).toThrow(/Operator 'some' is not valid for field 'label' \(String\)/);
    });
  });
});
