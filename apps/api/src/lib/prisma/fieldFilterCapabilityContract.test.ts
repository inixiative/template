import { describe, expect, it } from 'bun:test';
import type { LensNarrowing } from '@inixiative/json-rules';
import { db } from '@template/db';
import { lensFor } from '@template/db/lens';
import { serializeBracketQuery } from '@template/shared/bracketQuery';
import { buildWhereClause } from '#/lib/prisma/buildWhereClause';
import { buildSearchFieldsSchema } from '#/lib/routeTemplates/filters/buildSearchFieldsSchema';
import {
  type BracketQueryRecord,
  isBracketQueryRecord,
  parseBracketNotation,
} from '#/lib/utils/parseBracketNotation';

type ContractCase = {
  readonly name: string;
  readonly lens: LensNarrowing;
  readonly model:
    | 'user'
    | 'setting'
    | 'emailTemplate'
    | 'entitlement'
    | 'contact'
    | 'organization'
    | 'organizationUser';
  readonly input: BracketQueryRecord;
  readonly expectAccepted: boolean;
};

const userLens: LensNarrowing = {
  parent: lensFor('User'),
  root: {
    picks: [
      'name',
      'email',
      'image',
      'emailVerified',
      'jwtVersion',
      'platformRole',
      'createdAt',
      'updatedAt',
    ],
  },
};

const settingLens: LensNarrowing = {
  parent: lensFor('Setting'),
  root: { picks: ['valueNumber'] },
};

const emailTemplateLens: LensNarrowing = {
  parent: lensFor('EmailTemplate'),
  root: { picks: ['componentSlugs'] },
};

const entitlementLens: LensNarrowing = {
  parent: lensFor('Entitlement'),
  root: { picks: ['actions'] },
};

const contactLens: LensNarrowing = {
  parent: lensFor('Contact'),
  root: { picks: ['permissionRules', 'acceptedKinds', 'deliverability'] },
};

const organizationLens: LensNarrowing = {
  parent: lensFor('Organization'),
  root: { relations: { contacts: { picks: ['label'] } } },
};

const organizationUserLens: LensNarrowing = {
  parent: lensFor('OrganizationUser'),
  root: { relations: { user: { picks: ['name'] } } },
};

const CONTRACT_CASES: readonly ContractCase[] = [
  // String + mode + null-in-in + field reference
  {
    name: 'User.name contains with mode insensitive',
    lens: userLens,
    model: 'user',
    input: { name: { contains: 'alice', mode: 'insensitive' } },
    expectAccepted: true,
  },
  {
    name: 'User.name in with concrete value and null',
    lens: userLens,
    model: 'user',
    input: { name: { in: ['alice', null] } },
    expectAccepted: true,
  },
  {
    name: 'User.name notIn rejects null element',
    lens: userLens,
    model: 'user',
    input: { name: { notIn: ['alice', null] } },
    expectAccepted: false,
  },
  {
    name: 'User.name contains rejects null',
    lens: userLens,
    model: 'user',
    input: { name: { contains: null } },
    expectAccepted: false,
  },
  {
    name: 'User.name rejects standalone mode without operator',
    lens: userLens,
    model: 'user',
    input: { name: { mode: 'insensitive' } },
    expectAccepted: false,
  },
  {
    name: 'User.name rejects [$] number on String equals',
    lens: userLens,
    model: 'user',
    input: { name: { equals: 123 } },
    expectAccepted: false,
  },
  {
    name: 'User.name rejects [$] number on bare String',
    lens: userLens,
    model: 'user',
    input: { name: 123 },
    expectAccepted: false,
  },
  {
    name: 'User.name in with only null',
    lens: userLens,
    model: 'user',
    input: { name: { in: [null] } },
    expectAccepted: true,
  },
  // Required (non-nullable) fields reject null on bare, equals, not, and in
  {
    name: 'User.email (required String) rejects bare null',
    lens: userLens,
    model: 'user',
    input: { email: null },
    expectAccepted: false,
  },
  {
    name: 'User.email (required String) rejects equals null',
    lens: userLens,
    model: 'user',
    input: { email: { equals: null } },
    expectAccepted: false,
  },
  {
    name: 'User.email (required String) rejects not null',
    lens: userLens,
    model: 'user',
    input: { email: { not: null } },
    expectAccepted: false,
  },
  {
    name: 'User.email (required String) rejects null inside in',
    lens: userLens,
    model: 'user',
    input: { email: { in: ['a@b.com', null] } },
    expectAccepted: false,
  },
  {
    name: 'User.jwtVersion (required Int) rejects equals null',
    lens: userLens,
    model: 'user',
    input: { jwtVersion: { equals: null } },
    expectAccepted: false,
  },
  {
    name: 'User.emailVerified (required Boolean) rejects equals null',
    lens: userLens,
    model: 'user',
    input: { emailVerified: { equals: null } },
    expectAccepted: false,
  },
  {
    name: 'User.createdAt (required DateTime) rejects equals null',
    lens: userLens,
    model: 'user',
    input: { createdAt: { equals: null } },
    expectAccepted: false,
  },
  {
    name: 'User.platformRole (required enum) rejects equals null',
    lens: userLens,
    model: 'user',
    input: { platformRole: { equals: null } },
    expectAccepted: false,
  },
  {
    name: 'User.platformRole (required enum) rejects null inside in',
    lens: userLens,
    model: 'user',
    input: { platformRole: { in: ['user', null] } },
    expectAccepted: false,
  },
  {
    name: 'User.platformRole (required enum) rejects [$] number',
    lens: userLens,
    model: 'user',
    input: { platformRole: { equals: 123 } },
    expectAccepted: false,
  },
  {
    name: 'Contact.deliverability (nullable enum) accepts null in equals and in',
    lens: contactLens,
    model: 'contact',
    input: { deliverability: { in: ['deliverable', null] } },
    expectAccepted: true,
  },
  {
    name: 'User.updatedAt gt field reference to createdAt',
    lens: userLens,
    model: 'user',
    input: { updatedAt: { gt: { $field: 'createdAt' } } },
    expectAccepted: true,
  },
  // DateTime & Int & Boolean & Float
  {
    name: 'User.createdAt rejects bare boolean',
    lens: userLens,
    model: 'user',
    input: { createdAt: true },
    expectAccepted: false,
  },
  {
    name: 'User.createdAt gt rejects null',
    lens: userLens,
    model: 'user',
    input: { createdAt: { gt: null } },
    expectAccepted: false,
  },
  {
    name: 'User.jwtVersion Int gt string and number',
    lens: userLens,
    model: 'user',
    input: { jwtVersion: { gte: 0 } },
    expectAccepted: true,
  },
  {
    name: 'User.emailVerified Boolean bare and equals',
    lens: userLens,
    model: 'user',
    input: { emailVerified: false },
    expectAccepted: true,
  },
  {
    name: 'Setting.valueNumber Float gt string',
    lens: settingLens,
    model: 'setting',
    input: { valueNumber: { gt: '1.5' } },
    expectAccepted: true,
  },
  {
    name: 'Setting.valueNumber Float gt number',
    lens: settingLens,
    model: 'setting',
    input: { valueNumber: { gt: 1.5 } },
    expectAccepted: true,
  },
  // Scalar list (String[]) — EmailTemplate.componentSlugs & Entitlement.actions
  {
    name: 'EmailTemplate.componentSlugs bare value compiles to has',
    lens: emailTemplateLens,
    model: 'emailTemplate',
    input: { componentSlugs: 'header' },
    expectAccepted: true,
  },
  {
    name: 'EmailTemplate.componentSlugs has',
    lens: emailTemplateLens,
    model: 'emailTemplate',
    input: { componentSlugs: { has: 'header' } },
    expectAccepted: true,
  },
  {
    name: 'EmailTemplate.componentSlugs hasSome',
    lens: emailTemplateLens,
    model: 'emailTemplate',
    input: { componentSlugs: { hasSome: ['header', 'footer'] } },
    expectAccepted: true,
  },
  {
    name: 'EmailTemplate.componentSlugs hasEvery',
    lens: emailTemplateLens,
    model: 'emailTemplate',
    input: { componentSlugs: { hasEvery: ['header'] } },
    expectAccepted: true,
  },
  {
    name: 'EmailTemplate.componentSlugs equals array',
    lens: emailTemplateLens,
    model: 'emailTemplate',
    input: { componentSlugs: { equals: ['header'] } },
    expectAccepted: true,
  },
  {
    name: 'EmailTemplate.componentSlugs isEmpty boolean',
    lens: emailTemplateLens,
    model: 'emailTemplate',
    input: { componentSlugs: { isEmpty: true } },
    expectAccepted: true,
  },
  {
    name: 'EmailTemplate.componentSlugs equals null',
    lens: emailTemplateLens,
    model: 'emailTemplate',
    input: { componentSlugs: { equals: null } },
    expectAccepted: true,
  },
  {
    name: 'EmailTemplate.componentSlugs has null',
    lens: emailTemplateLens,
    model: 'emailTemplate',
    input: { componentSlugs: { has: null } },
    expectAccepted: true,
  },
  {
    name: 'EmailTemplate.componentSlugs bare null',
    lens: emailTemplateLens,
    model: 'emailTemplate',
    input: { componentSlugs: null },
    expectAccepted: true,
  },
  {
    name: 'EmailTemplate.componentSlugs multi-operator list filter (has + isEmpty)',
    lens: emailTemplateLens,
    model: 'emailTemplate',
    input: { componentSlugs: { has: 'header', isEmpty: false } },
    expectAccepted: true,
  },
  {
    name: 'EmailTemplate.componentSlugs multi-operator list filter (has + hasSome)',
    lens: emailTemplateLens,
    model: 'emailTemplate',
    input: { componentSlugs: { has: 'header', hasSome: ['footer'] } },
    expectAccepted: true,
  },
  {
    name: 'EmailTemplate.componentSlugs rejects [$] number',
    lens: emailTemplateLens,
    model: 'emailTemplate',
    input: { componentSlugs: { has: 123 } },
    expectAccepted: false,
  },
  {
    name: 'EmailTemplate.componentSlugs rejects contains (invalid on Prisma String[])',
    lens: emailTemplateLens,
    model: 'emailTemplate',
    input: { componentSlugs: { contains: 'header' } },
    expectAccepted: false,
  },
  {
    name: 'Entitlement.actions rejects contains',
    lens: entitlementLens,
    model: 'entitlement',
    input: { actions: { contains: 'read' } },
    expectAccepted: false,
  },
  {
    name: 'Entitlement.actions rejects null in hasSome',
    lens: entitlementLens,
    model: 'entitlement',
    input: { actions: { hasSome: ['read', null] } },
    expectAccepted: false,
  },
  // Enum list (CommunicationKind[]) — Contact.acceptedKinds
  {
    name: 'Contact.acceptedKinds has enum member',
    lens: contactLens,
    model: 'contact',
    input: { acceptedKinds: { has: 'platform' } },
    expectAccepted: true,
  },
  {
    name: 'Contact.acceptedKinds isEmpty boolean skips enum membership check',
    lens: contactLens,
    model: 'contact',
    input: { acceptedKinds: { isEmpty: false } },
    expectAccepted: true,
  },
  {
    name: 'Contact.acceptedKinds multi-operator enum list filter (has + hasEvery)',
    lens: contactLens,
    model: 'contact',
    input: { acceptedKinds: { has: 'platform', hasEvery: ['activity'] } },
    expectAccepted: true,
  },
  {
    name: 'Contact.acceptedKinds rejects [$] number',
    lens: contactLens,
    model: 'contact',
    input: { acceptedKinds: { has: 123 } },
    expectAccepted: false,
  },
  {
    name: 'Contact.acceptedKinds rejects invalid enum member',
    lens: contactLens,
    model: 'contact',
    input: { acceptedKinds: { has: 'notAKind' } },
    expectAccepted: false,
  },
  // Json — Contact.permissionRules
  {
    name: 'Contact.permissionRules bare boolean false',
    lens: contactLens,
    model: 'contact',
    input: { permissionRules: false },
    expectAccepted: true,
  },
  {
    name: 'Contact.permissionRules bare null',
    lens: contactLens,
    model: 'contact',
    input: { permissionRules: null },
    expectAccepted: true,
  },
  {
    name: 'Contact.permissionRules rejects bare string',
    lens: contactLens,
    model: 'contact',
    input: { permissionRules: 'plain' },
    expectAccepted: false,
  },
  {
    name: 'Contact.permissionRules rejects null on string_contains',
    lens: contactLens,
    model: 'contact',
    input: { permissionRules: { string_contains: null } },
    expectAccepted: false,
  },
  {
    name: 'Contact.permissionRules rejects [$] number on string_contains',
    lens: contactLens,
    model: 'contact',
    input: { permissionRules: { string_contains: 123 } },
    expectAccepted: false,
  },
  {
    name: 'Contact.permissionRules rejects path-only filter',
    lens: contactLens,
    model: 'contact',
    input: { permissionRules: { path: ['a'] } },
    expectAccepted: false,
  },
  {
    name: 'Contact.permissionRules rejects nested object on equals',
    lens: contactLens,
    model: 'contact',
    input: { permissionRules: { equals: { nested: 'x' } } },
    expectAccepted: false,
  },
  {
    name: 'User.name in with concrete value and null plus sibling not: null',
    lens: userLens,
    model: 'user',
    input: { name: { in: ['alice', null], not: null } },
    expectAccepted: true,
  },
  {
    name: 'User.name in with concrete value and null plus sibling startsWith and mode insensitive',
    lens: userLens,
    model: 'user',
    input: { name: { in: ['alice', null], startsWith: 'a', mode: 'insensitive' } },
    expectAccepted: true,
  },
  {
    name: 'User.name rejects empty filter object',
    lens: userLens,
    model: 'user',
    input: { name: {} },
    expectAccepted: false,
  },
  {
    name: 'User.jwtVersion rejects empty filter object',
    lens: userLens,
    model: 'user',
    input: { jwtVersion: {} },
    expectAccepted: false,
  },
  {
    name: 'Contact.permissionRules rejects non-string path array elements',
    lens: contactLens,
    model: 'contact',
    input: { permissionRules: { path: [null, 'a'], equals: 'x' } },
    expectAccepted: false,
  },
  {
    name: 'User.name rejects mode alongside field reference',
    lens: userLens,
    model: 'user',
    input: { name: { equals: { $field: 'email' }, mode: 'insensitive' } },
    expectAccepted: false,
  },
  {
    name: 'Organization.contacts (to-many) rejects bare nested filter without some/every/none',
    lens: organizationLens,
    model: 'organization',
    input: { contacts: { label: 'primary' } },
    expectAccepted: false,
  },
  {
    name: 'Organization.contacts (to-many) rejects to-one operator is',
    lens: organizationLens,
    model: 'organization',
    input: { contacts: { is: { label: 'primary' } } },
    expectAccepted: false,
  },
  {
    name: 'OrganizationUser.user (to-one) rejects to-many operator some',
    lens: organizationUserLens,
    model: 'organizationUser',
    input: { user: { some: { name: 'alice' } } },
    expectAccepted: false,
  },
  // Nested relation null-in-`in` lowering
  {
    name: 'Organization.contacts.some.label in with concrete value and null',
    lens: organizationLens,
    model: 'organization',
    input: { contacts: { some: { label: { in: ['primary', null] } } } },
    expectAccepted: true,
  },
  {
    name: 'OrganizationUser.user.name in with only null (to-one relation)',
    lens: organizationUserLens,
    model: 'organizationUser',
    input: { user: { name: { in: [null] } } },
    expectAccepted: true,
  },
  {
    name: 'User.name similar',
    lens: userLens,
    model: 'user',
    input: { name: { similar: 'Hamiltn' } },
    expectAccepted: true,
  },
  {
    name: 'User.name wordSimilar with mode insensitive',
    lens: userLens,
    model: 'user',
    input: { name: { wordSimilar: 'Hamiltn', mode: 'insensitive' } },
    expectAccepted: true,
  },
  {
    name: 'User.name similar beside a nullable in',
    lens: userLens,
    model: 'user',
    input: { name: { similar: 'Hamiltn', in: ['a', null] } },
    expectAccepted: true,
  },
  {
    name: 'User.name rejects similar with mode default',
    lens: userLens,
    model: 'user',
    input: { name: { similar: 'Hamiltn', mode: 'default' } },
    expectAccepted: false,
  },
  {
    name: 'User.name rejects similar and wordSimilar together',
    lens: userLens,
    model: 'user',
    input: { name: { similar: 'x', wordSimilar: 'x' } },
    expectAccepted: false,
  },
  {
    name: 'User.name rejects a null trigram term',
    lens: userLens,
    model: 'user',
    input: { name: { similar: null } },
    expectAccepted: false,
  },
  {
    name: 'User.name rejects a blank trigram term',
    lens: userLens,
    model: 'user',
    input: { name: { similar: '   ' } },
    expectAccepted: false,
  },
  {
    name: 'User.name rejects a 51-character trigram term',
    lens: userLens,
    model: 'user',
    input: { name: { similar: 'a'.repeat(51) } },
    expectAccepted: false,
  },
  {
    name: 'User.name rejects a field reference as a trigram term',
    lens: userLens,
    model: 'user',
    input: { name: { similar: { $field: 'email' } } },
    expectAccepted: false,
  },
  {
    name: 'User.image rejects similar (no trigram index)',
    lens: userLens,
    model: 'user',
    input: { image: { similar: 'x' } },
    expectAccepted: false,
  },
  {
    name: 'Organization.contacts.some.label similar across a to-many relation',
    lens: organizationLens,
    model: 'organization',
    input: { contacts: { some: { label: { similar: 'Hamiltn' } } } },
    expectAccepted: true,
  },
  {
    name: 'OrganizationUser.user.name similar across a to-one relation',
    lens: organizationUserLens,
    model: 'organizationUser',
    input: { user: { name: { similar: 'Hamiltn' } } },
    expectAccepted: true,
  },
];

describe('fieldFilterCapability schema ↔ runtime ↔ Prisma contract', () => {
  for (const testCase of CONTRACT_CASES) {
    it(testCase.name, async () => {
      const schema = buildSearchFieldsSchema(testCase.lens);
      expect(schema).toBeDefined();
      const parsed = schema?.safeParse(testCase.input);
      expect(parsed?.success).toBe(testCase.expectAccepted);

      if (!testCase.expectAccepted) {
        expect(() =>
          buildWhereClause({ filterLens: testCase.lens, searchFields: testCase.input }),
        ).toThrow();
        return;
      }

      const where = buildWhereClause({ filterLens: testCase.lens, searchFields: testCase.input });
      const delegate = db[testCase.model] as unknown as {
        findMany: (args: { where: unknown }) => Promise<unknown[]>;
      };
      const rows = await delegate.findMany({ where });
      expect(Array.isArray(rows)).toBe(true);
    });
  }

  it('round-trips single-element null `in` over the bracket wire (serialize → parse → Prisma)', async () => {
    const query = decodeURIComponent(
      serializeBracketQuery({ name: { in: [null] } }, 'searchFields').toString(),
    );
    expect(query).toBe('searchFields[name][in][:]=null');
    const parsed = parseBracketNotation(`?${query}`, 'searchFields').searchFields;
    expect(parsed).toEqual({ name: { in: null } });
    if (!isBracketQueryRecord(parsed)) throw new Error('expected bracket query record');
    const where = buildWhereClause({ filterLens: userLens, searchFields: parsed });
    const rows = await db.user.findMany({ where });
    expect(Array.isArray(rows)).toBe(true);
  });

  it('rejects mode-only and invalid mode values even under skipFieldValidation (superadmin)', () => {
    expect(() =>
      buildWhereClause({
        filterLens: userLens,
        searchFields: { name: { mode: 'insensitive' } },
        skipFieldValidation: true,
      }),
    ).toThrow(/requires an operator alongside 'mode'/);
    expect(() =>
      buildWhereClause({
        filterLens: userLens,
        searchFields: { name: { contains: 'a', mode: 'bogus' } },
        skipFieldValidation: true,
      }),
    ).toThrow(/Invalid 'mode' value 'bogus'/);
  });
});
