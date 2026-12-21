import { describe, expect, it } from 'bun:test';
import type { LensNarrowing } from '@inixiative/json-rules';
import { db } from '@template/db';
import { lensFor } from '@template/db/lens';
import { buildWhereClause } from '#/lib/prisma/buildWhereClause';
import { buildSearchFieldsSchema } from '#/lib/routeTemplates/filters/buildSearchFieldsSchema';
import type { BracketQueryRecord } from '#/lib/utils/parseBracketNotation';

type ContractCase = {
  readonly name: string;
  readonly lens: LensNarrowing;
  readonly model: 'user' | 'setting' | 'emailTemplate' | 'entitlement' | 'contact';
  readonly input: BracketQueryRecord;
  readonly expectAccepted: boolean;
};

const userLens: LensNarrowing = {
  parent: lensFor('User'),
  root: { picks: ['name', 'email', 'emailVerified', 'jwtVersion', 'createdAt', 'updatedAt'] },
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
  root: { picks: ['permissionRules', 'acceptedKinds'] },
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
});
