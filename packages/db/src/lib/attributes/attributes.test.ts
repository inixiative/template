import { afterEach, describe, expect, it } from 'bun:test';
import { Operator } from '@inixiative/json-rules';
import { db, Prisma } from '@template/db';
import {
  type AttributeJsonComparison,
  attributeOrderBy,
  attributeWhereEquals,
  attributeWhereIn,
  attributeWhereJsonContains,
  attributeWhereJsonPath,
  attributeWhereListContains,
  attributeWhereListContainsAll,
  attributeWhereListContainsAny,
  attributeWhereRange,
  buildAttributeUpsertData,
  decodeAttributeValue,
  decodeStoredAttributeValue,
  encodeAttributeColumns,
  packAttributeValue,
  unpackAttributeValue,
  validateAttributeWrite,
} from '@template/db/lib/attributes';
import {
  cleanupTouchedTables,
  createIntegration,
  createOrganization,
  createOrganizationUser,
  createProject,
  createProjectIntegration,
  createSetting,
  createSpace,
  createSpaceUser,
} from '@template/db/test';
import {
  type AttributeListItem,
  type AttributeListValueType,
  AttributeValidationError,
  defineAttributeField,
} from '@template/shared/attributes';

const syntheticNumberDef = defineAttributeField({
  key: 'test.maxTasks',
  valueType: 'number',
  conditions: {
    all: [
      { field: 'value', operator: Operator.greaterThanEquals, value: 1, error: 'At least 1' },
      { field: 'value', operator: Operator.lessThanEquals, value: 100, error: 'At most 100' },
    ],
  },
  defaultValue: 10,
  label: 'Max Tasks',
  description: 'Synthetic number attribute for DB operator tests.',
});

const syntheticBoolDef = defineAttributeField({
  key: 'test.enabled',
  valueType: 'boolean',
  defaultValue: false,
  label: 'Enabled',
  description: 'Synthetic boolean attribute for DB tests.',
});

const syntheticDateDef = defineAttributeField({
  key: 'test.snoozeUntil',
  valueType: 'date',
  defaultValue: null,
  label: 'Snooze Until',
  description: 'Synthetic date attribute for DB operator tests.',
});

const syntheticJsonDef = defineAttributeField({
  key: 'test.quietHours',
  valueType: 'json',
  defaultValue: { enabled: false, startHour: 22 },
  label: 'Quiet Hours',
  description: 'Synthetic JSON attribute for DB tests.',
});

const syntheticTopicsDef = defineAttributeField({
  key: 'test.topics',
  valueType: 'text[]',
  options: ['inquiries', 'security', 'billing', 'digest'].map((value) => ({ value, label: value })),
  defaultValue: ['inquiries', 'security'],
  label: 'Topics',
  description: 'Synthetic text list for Postgres GIN tests.',
});

describe('Attribute model capability (6-column codec, operators, Postgres GIN indexes)', () => {
  afterEach(async () => {
    await cleanupTouchedTables(db);
  });

  describe('codec, pack/unpack, and write validation', () => {
    it('packs a date, and unpacks it without being told its type', () => {
      const dateIso = '2026-12-15T18:30:00.000Z';
      const packedDate = packAttributeValue('date', dateIso);
      expect(packedDate.valueDate).toBeInstanceOf(Date);
      expect(packedDate.valueDate?.toISOString()).toBe(dateIso);
      expect((unpackAttributeValue(packedDate) as Date).toISOString()).toBe(dateIso);
    });

    it('rejects unknown locators, invalid values, and Prisma.JsonNull in a json setting', () => {
      expect(() => encodeAttributeColumns('setting', 'unknown.key', true)).toThrow(
        'Unknown attribute locator',
      );
      expect(() =>
        encodeAttributeColumns('setting', 'general.defaultTimezone', 'Not/A_Zone'),
      ).toThrow('Invalid value');

      expect(() =>
        validateAttributeWrite(
          'setting',
          {
            resourceModel: 'User',
            key: syntheticJsonDef.key,
            valueJson: Prisma.JsonNull,
          },
          { resolveDefinition: () => syntheticJsonDef },
        ),
      ).toThrow(/Prisma\.JsonNull/);
    });

    it('preserves plain json string[] payloads verbatim while canonicalizing lists', () => {
      const jsonPacked = packAttributeValue('json', ['b', 'a', 'b']);
      expect(jsonPacked.valueJson).toEqual(['b', 'a', 'b']);
      expect(unpackAttributeValue(jsonPacked, 'json')).toEqual(['b', 'a', 'b']);

      const multiPacked = packAttributeValue('text[]', ['b', 'a', 'b']);
      expect(multiPacked.valueJson).toBe(Prisma.DbNull);
      expect(multiPacked.valueJsonArray).toEqual(['a', 'b']);
      expect(unpackAttributeValue(multiPacked, 'text[]')).toEqual(['a', 'b']);
      expect(unpackAttributeValue(multiPacked)).toEqual(['a', 'b']);

      const inspectedMulti = validateAttributeWrite(
        'setting',
        {
          resourceModel: 'User',
          key: syntheticTopicsDef.key,
          valueJsonArray: ['security', 'billing', 'security'],
        },
        { resolveDefinition: () => syntheticTopicsDef },
      );
      expect(inspectedMulti).toMatchObject({
        normalizedColumn: 'valueJsonArray',
        value: ['billing', 'security'],
      });
    });

    it('validates runtime operand types and finite numbers in attributeWhereEquals and attributeWhereIn', () => {
      expect(() =>
        attributeWhereEquals('Setting', syntheticNumberDef.key, Number.NaN, {
          definition: syntheticNumberDef,
        }),
      ).toThrow(/finite number/);
      expect(() =>
        attributeWhereEquals('setting', syntheticNumberDef.key, Number.POSITIVE_INFINITY, {
          definition: syntheticNumberDef,
        }),
      ).toThrow(/finite number/);
      expect(() =>
        attributeWhereEquals('setting', syntheticNumberDef.key, '25', {
          definition: syntheticNumberDef,
        }),
      ).toThrow(/finite number/);
      expect(() =>
        attributeWhereEquals('setting', syntheticBoolDef.key, 'true', {
          definition: syntheticBoolDef,
        }),
      ).toThrow(/boolean/);
      expect(() => attributeWhereEquals('setting', 'general.defaultTimezone', 123)).toThrow(
        /string/,
      );
      expect(() =>
        attributeWhereEquals('setting', syntheticJsonDef.key, null, {
          definition: syntheticJsonDef,
        }),
      ).toThrow(/non-null JSON/);
      expect(() =>
        attributeWhereEquals('setting', syntheticJsonDef.key, Prisma.JsonNull, {
          definition: syntheticJsonDef,
        }),
      ).toThrow(/non-null JSON/);

      expect(() =>
        attributeWhereIn('Setting', syntheticNumberDef.key, [10, Number.NaN], {
          definition: syntheticNumberDef,
        }),
      ).toThrow(/finite number/);
      expect(() =>
        attributeWhereIn('setting', 'general.defaultTimezone', ['UTC', 42 as unknown as string]),
      ).toThrow(/string/);
    });

    it('decodes stored values and falls back to defaultValue when disabled', async () => {
      const { entity: member, context } = await createOrganizationUser();
      const { entity: setting } = await createSetting({
        resourceModel: 'OrganizationUser',
        resourceId: member.id,
        resourceOrganizationId: context.organization.id,
        resourceUserId: context.user.id,
        key: syntheticNumberDef.key,
        disabled: true,
        ...buildAttributeUpsertData('setting', syntheticNumberDef.key, 42, {
          definition: syntheticNumberDef,
        }),
      });

      expect(
        decodeStoredAttributeValue('setting', setting, { definition: syntheticNumberDef }),
      ).toBe(42);
      expect(decodeAttributeValue('setting', setting, { definition: syntheticNumberDef })).toBe(10);
    });
  });

  describe('typed Attribute operators against live Postgres (number, date, and GIN array_contains)', () => {
    it('queries numbers, dates, ranges, ordering, canonical list equals, and GIN array_contains', async () => {
      const { entity: org } = await createOrganization();
      const { entity: memberA, context: ctxA } = await createOrganizationUser(
        {},
        { organization: org },
      );
      const { entity: memberB, context: ctxB } = await createOrganizationUser(
        {},
        { organization: org },
      );
      const { entity: memberC, context: ctxC } = await createOrganizationUser(
        {},
        { organization: org },
      );

      // Numeric Float? values
      await createSetting({
        resourceModel: 'OrganizationUser',
        resourceId: memberA.id,
        resourceOrganizationId: org.id,
        resourceUserId: ctxA.user.id,
        key: syntheticNumberDef.key,
        ...encodeAttributeColumns('setting', syntheticNumberDef.key, 5, {
          definition: syntheticNumberDef,
        }),
      });
      await createSetting({
        resourceModel: 'OrganizationUser',
        resourceId: memberB.id,
        resourceOrganizationId: org.id,
        resourceUserId: ctxB.user.id,
        key: syntheticNumberDef.key,
        ...encodeAttributeColumns('setting', syntheticNumberDef.key, 25, {
          definition: syntheticNumberDef,
        }),
      });
      await createSetting({
        resourceModel: 'OrganizationUser',
        resourceId: memberC.id,
        resourceOrganizationId: org.id,
        resourceUserId: ctxC.user.id,
        key: syntheticNumberDef.key,
        ...encodeAttributeColumns('setting', syntheticNumberDef.key, 80, {
          definition: syntheticNumberDef,
        }),
      });

      const inRange = await db.setting.findMany({
        where: attributeWhereRange(
          'Setting',
          syntheticNumberDef.key,
          { gte: 10, lte: 90 },
          { definition: syntheticNumberDef },
        ),
        orderBy: attributeOrderBy('Setting', syntheticNumberDef.key, 'desc', {
          definition: syntheticNumberDef,
        }),
      });
      expect(
        inRange.map((row) =>
          decodeStoredAttributeValue('setting', row, { definition: syntheticNumberDef }),
        ),
      ).toEqual([80, 25]);

      const exact = await db.setting.findMany({
        where: attributeWhereEquals('setting', syntheticNumberDef.key, 25, {
          definition: syntheticNumberDef,
        }),
      });
      expect(exact).toHaveLength(1);
      expect(exact[0]?.resourceId).toBe(memberB.id);

      const inSet = await db.setting.findMany({
        where: attributeWhereIn('setting', syntheticNumberDef.key, [5, 80], {
          definition: syntheticNumberDef,
        }),
        orderBy: attributeOrderBy('setting', syntheticNumberDef.key, 'asc', {
          definition: syntheticNumberDef,
        }),
      });
      expect(inSet.map((row) => row.resourceId)).toEqual([memberA.id, memberC.id]);

      // DateTime? values + date range + date equals + date in + date orderBy
      const d1 = new Date('2026-12-01T00:00:00.000Z');
      const d2 = new Date('2026-12-10T00:00:00.000Z');
      const d3 = new Date('2026-12-20T00:00:00.000Z');

      await createSetting({
        resourceModel: 'User',
        resourceUserId: ctxA.user.id,
        key: syntheticDateDef.key,
        ...encodeAttributeColumns('setting', syntheticDateDef.key, d1, {
          definition: syntheticDateDef,
        }),
      });
      await createSetting({
        resourceModel: 'User',
        resourceUserId: ctxB.user.id,
        key: syntheticDateDef.key,
        ...encodeAttributeColumns('setting', syntheticDateDef.key, d2, {
          definition: syntheticDateDef,
        }),
      });
      await createSetting({
        resourceModel: 'User',
        resourceUserId: ctxC.user.id,
        key: syntheticDateDef.key,
        ...encodeAttributeColumns('setting', syntheticDateDef.key, d3, {
          definition: syntheticDateDef,
        }),
      });

      const datesInRange = await db.setting.findMany({
        where: attributeWhereRange(
          'setting',
          syntheticDateDef.key,
          { gte: '2026-12-05T00:00:00.000Z', lte: '2026-12-25T00:00:00.000Z' },
          { definition: syntheticDateDef },
        ),
        orderBy: attributeOrderBy('setting', syntheticDateDef.key, 'asc', {
          definition: syntheticDateDef,
        }),
      });
      expect(datesInRange.map((row) => row.resourceUserId)).toEqual([ctxB.user.id, ctxC.user.id]);

      const exactDate = await db.setting.findMany({
        where: attributeWhereEquals('setting', syntheticDateDef.key, d2.toISOString(), {
          definition: syntheticDateDef,
        }),
      });
      expect(exactDate.map((row) => row.resourceUserId)).toEqual([ctxB.user.id]);

      const dateInSet = await db.setting.findMany({
        where: attributeWhereIn('setting', syntheticDateDef.key, [d1, d3], {
          definition: syntheticDateDef,
        }),
        orderBy: attributeOrderBy('setting', syntheticDateDef.key, 'desc', {
          definition: syntheticDateDef,
        }),
      });
      expect(dateInSet.map((row) => row.resourceUserId)).toEqual([ctxC.user.id, ctxA.user.id]);

      // Canonical set equality + GIN array_contains (@>) queries
      await createSetting({
        resourceModel: 'User',
        resourceUserId: ctxA.user.id,
        key: syntheticTopicsDef.key,
        ...encodeAttributeColumns('setting', syntheticTopicsDef.key, ['security', 'inquiries'], {
          definition: syntheticTopicsDef,
        }),
      });
      await createSetting({
        resourceModel: 'User',
        resourceUserId: ctxB.user.id,
        key: syntheticTopicsDef.key,
        ...encodeAttributeColumns('setting', syntheticTopicsDef.key, ['billing', 'security'], {
          definition: syntheticTopicsDef,
        }),
      });
      await createSetting({
        resourceModel: 'User',
        resourceUserId: ctxC.user.id,
        key: syntheticTopicsDef.key,
        ...encodeAttributeColumns('setting', syntheticTopicsDef.key, ['digest'], {
          definition: syntheticTopicsDef,
        }),
      });

      const exactSetReversed = await db.setting.findMany({
        where: attributeWhereEquals(
          'setting',
          syntheticTopicsDef.key,
          ['inquiries', 'security', 'inquiries'],
          { definition: syntheticTopicsDef },
        ),
      });
      expect(exactSetReversed.map((row) => row.resourceUserId)).toEqual([ctxA.user.id]);

      const hasSecurity = await db.setting.findMany({
        where: attributeWhereListContains('setting', syntheticTopicsDef.key, 'security', {
          definition: syntheticTopicsDef,
        }),
      });
      expect(new Set(hasSecurity.map((row) => row.resourceUserId))).toEqual(
        new Set([ctxA.user.id, ctxB.user.id]),
      );

      const hasBoth = await db.setting.findMany({
        where: attributeWhereListContainsAll(
          'setting',
          syntheticTopicsDef.key,
          ['inquiries', 'security'],
          { definition: syntheticTopicsDef },
        ),
      });
      expect(hasBoth.map((row) => row.resourceUserId)).toEqual([ctxA.user.id]);

      const hasEither = await db.setting.findMany({
        where: attributeWhereListContainsAny(
          'setting',
          syntheticTopicsDef.key,
          ['billing', 'digest'],
          { definition: syntheticTopicsDef },
        ),
      });
      expect(new Set(hasEither.map((row) => row.resourceUserId))).toEqual(
        new Set([ctxB.user.id, ctxC.user.id]),
      );
    });

    it('keeps lists of numbers and of booleans in the same column as text, each found by its own type', async () => {
      const { entity: org } = await createOrganization();
      const { context: ctxA } = await createOrganizationUser({}, { organization: org });
      const { context: ctxB } = await createOrganizationUser({}, { organization: org });
      const listDef = (key: string, valueType: AttributeListValueType) =>
        defineAttributeField({ key, valueType, label: key, description: key });
      const seats = listDef('test.seats', 'number[]');
      const answers = listDef('test.answers', 'boolean[]');
      const labels = listDef('test.labels', 'text[]');
      const store = (
        userId: string,
        definition: typeof seats,
        value: readonly AttributeListItem[],
      ) =>
        createSetting({
          resourceModel: 'User',
          resourceUserId: userId,
          key: definition.key,
          ...encodeAttributeColumns('setting', definition.key, value, { definition }),
        });
      await store(ctxA.user.id, seats, [10, 2, 10]);
      await store(ctxB.user.id, seats, [2]);
      await store(ctxA.user.id, answers, [true]);
      await store(ctxB.user.id, labels, ['10', 'true']);

      const usersHaving = async (definition: typeof seats, value: AttributeListItem) => {
        const rows = await db.setting.findMany({
          where: attributeWhereListContains('setting', definition.key, value, { definition }),
        });
        return rows.map((row) => row.resourceUserId);
      };
      expect(await usersHaving(seats, 10)).toEqual([ctxA.user.id]);
      expect(await usersHaving(answers, true)).toEqual([ctxA.user.id]);
      expect(await usersHaving(labels, '10')).toEqual([ctxB.user.id]);
      expect(() =>
        attributeWhereListContains('setting', seats.key, '10', { definition: seats }),
      ).toThrow(AttributeValidationError);

      const equalSet = await db.setting.findMany({
        where: attributeWhereEquals('setting', seats.key, [2, 10], { definition: seats }),
      });
      expect(equalSet.map((row) => row.valueJsonArray)).toEqual([[2, 10]]);
    });

    describe('inside a json value', () => {
      const jsonOptions = { definition: syntheticJsonDef };
      const storeEach = async (values: Record<string, unknown>) => {
        const { entity: org } = await createOrganization();
        const nameByUserId = new Map<string | null, string>();
        for (const [name, value] of Object.entries(values)) {
          const { context } = await createOrganizationUser({}, { organization: org });
          nameByUserId.set(context.user.id, name);
          await createSetting({
            resourceModel: 'User',
            resourceUserId: context.user.id,
            key: syntheticJsonDef.key,
            ...encodeAttributeColumns('setting', syntheticJsonDef.key, value, jsonOptions),
          });
        }
        return async (where: Record<string, unknown>) => {
          const rows = await db.setting.findMany({ where });
          return rows.map((row) => nameByUserId.get(row.resourceUserId)).sort();
        };
      };
      const hours = {
        early: { startHour: 7, zone: { name: 'Europe/Paris' }, days: ['mon', 'tue'] },
        late: { startHour: 22, zone: { name: 'America/Lima' }, days: ['tue'] },
        text: { startHour: '22' },
        list: [{ startHour: 22 }, 'tue'],
      };

      it('finds an object or a list by a part of it', async () => {
        const find = await storeEach(hours);
        const contains = (part: Prisma.InputJsonValue) =>
          find(attributeWhereJsonContains('setting', syntheticJsonDef.key, part, jsonOptions));
        expect(await contains({ startHour: 22 })).toEqual(['late']);
        expect(await contains({ zone: { name: 'Europe/Paris' } })).toEqual(['early']);
        expect(await contains({ days: ['tue'] })).toEqual(['early', 'late']);
        expect(await contains({ startHour: 7, days: ['tue', 'mon'] })).toEqual(['early']);
        expect(await contains([{ startHour: 22 }])).toEqual(['list']);
        expect(await contains({ startHour: 9 })).toEqual([]);
        expect(await contains({ note: `it's "quoted" $1` })).toEqual([]);
      });

      it('compares the value at a path, and never one of another type', async () => {
        const find = await storeEach(hours);
        const at = (path: [string, ...string[]], comparison: AttributeJsonComparison) =>
          find(
            attributeWhereJsonPath('setting', syntheticJsonDef.key, path, comparison, jsonOptions),
          );
        expect(await at(['startHour'], { equals: 22 })).toEqual(['late']);
        expect(await at(['startHour'], { not: 22 })).toEqual(['early', 'text']);
        expect(await at(['startHour'], { gte: 7, lt: 22 })).toEqual(['early']);
        expect(await at(['startHour'], { gt: 1 })).toEqual(['early', 'late']);
        expect(
          await at(['zone', 'name'], { string_contains: 'europe', mode: 'insensitive' }),
        ).toEqual(['early']);
        expect(await at(['days'], { array_contains: ['mon'] })).toEqual(['early']);
      });

      it('keeps to its own key, and adds to other conditions', async () => {
        const find = await storeEach({ late: hours.late });
        const contains = attributeWhereJsonContains(
          'setting',
          syntheticJsonDef.key,
          { startHour: 22 },
          jsonOptions,
        );
        expect(await find({ AND: [contains, { disabled: false }] })).toEqual(['late']);
        expect(await find({ NOT: contains })).toEqual([]);
        expect(await find({ ...contains, key: 'test.other' })).toEqual([]);
      });

      it('refuses an attribute that holds no json, and a path with nothing to compare', () => {
        const topics = { definition: syntheticTopicsDef };
        expect(() =>
          attributeWhereJsonContains('setting', syntheticTopicsDef.key, {}, topics),
        ).toThrow("requires valueType 'json', got 'text[]'");
        expect(() =>
          attributeWhereJsonPath('setting', syntheticJsonDef.key, ['startHour'], {}, jsonOptions),
        ).toThrow('requires a comparison');
      });

      it('has an index for a search by a part', async () => {
        const plan = await db.txn(async () => {
          await db.$executeRaw`SET LOCAL enable_seqscan = off`;
          return db.$queryRaw`EXPLAIN SELECT "id" FROM "Setting" WHERE "valueJson" @> ${'{"startHour":22}'}::jsonb`;
        });
        expect(JSON.stringify(plan)).toContain('Setting_valueJson_idx');
      });
    });
  });

  describe('partial unique indexes across all 8 resourceModels', () => {
    it('isolates all 8 SettingResourceModel arms without cross-arm collisions and frees keys on soft-delete', async () => {
      const { entity: member, context } = await createOrganizationUser();
      const { user, organization } = context;
      const { entity: space } = await createSpace({}, { organization });
      const { entity: spaceUser } = await createSpaceUser(
        {},
        { organization, user, organizationUser: member, space },
      );
      const { entity: project } = await createProject({
        ownerModel: 'Organization',
        organizationId: organization.id,
      });
      const { entity: integration } = await createIntegration({
        ownerModel: 'Organization',
        organizationId: organization.id,
      });
      const { entity: projectIntegration } = await createProjectIntegration(
        {},
        { project, integration },
      );

      const userSetting = (
        await createSetting({
          resourceModel: 'User',
          resourceUserId: user.id,
          key: 'general.defaultTimezone',
          ...encodeAttributeColumns('setting', 'general.defaultTimezone', 'UTC'),
        })
      ).entity;
      await createSetting({
        resourceModel: 'Organization',
        resourceOrganizationId: organization.id,
        key: 'general.defaultTimezone',
        ...encodeAttributeColumns('setting', 'general.defaultTimezone', 'America/New_York'),
      });
      await createSetting({
        resourceModel: 'OrganizationUser',
        resourceId: member.id,
        resourceOrganizationId: organization.id,
        resourceUserId: user.id,
        key: 'general.defaultTimezone',
        ...encodeAttributeColumns('setting', 'general.defaultTimezone', 'Europe/London'),
      });
      await createSetting({
        resourceModel: 'Space',
        resourceOrganizationId: organization.id,
        resourceSpaceId: space.id,
        key: 'general.defaultTimezone',
        ...encodeAttributeColumns('setting', 'general.defaultTimezone', 'Asia/Tokyo'),
      });
      await createSetting({
        resourceModel: 'SpaceUser',
        resourceId: spaceUser.id,
        resourceOrganizationId: organization.id,
        resourceSpaceId: space.id,
        resourceUserId: user.id,
        key: 'general.defaultTimezone',
        ...encodeAttributeColumns('setting', 'general.defaultTimezone', 'Europe/Paris'),
      });
      await createSetting({
        resourceModel: 'Project',
        resourceProjectId: project.id,
        key: 'general.defaultTimezone',
        ...encodeAttributeColumns('setting', 'general.defaultTimezone', 'America/Chicago'),
      });
      await createSetting({
        resourceModel: 'Integration',
        resourceIntegrationId: integration.id,
        key: 'general.defaultTimezone',
        ...encodeAttributeColumns('setting', 'general.defaultTimezone', 'America/Los_Angeles'),
      });
      await createSetting({
        resourceModel: 'ProjectIntegration',
        resourceProjectIntegrationId: projectIntegration.id,
        key: 'general.defaultTimezone',
        ...encodeAttributeColumns('setting', 'general.defaultTimezone', 'Australia/Sydney'),
      });

      await expect(
        createSetting({
          resourceModel: 'User',
          resourceUserId: user.id,
          key: 'general.defaultTimezone',
          ...encodeAttributeColumns('setting', 'general.defaultTimezone', 'Europe/Berlin'),
        }),
      ).rejects.toThrow();

      await db.setting.update({
        where: { id: userSetting.id },
        data: { deletedAt: new Date() },
      });
      const recreated = (
        await createSetting({
          resourceModel: 'User',
          resourceUserId: user.id,
          key: 'general.defaultTimezone',
          ...encodeAttributeColumns('setting', 'general.defaultTimezone', 'Europe/Berlin'),
        })
      ).entity;
      expect(recreated.id).not.toBe(userSetting.id);
    });
  });
});
