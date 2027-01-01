import { afterEach, describe, expect, it } from 'bun:test';
import { type Condition, executePrismaPlan, Operator, toPrisma } from '@inixiative/json-rules';
import { db, Prisma } from '@template/db';
import { lensFor } from '@template/db/lens/lensFor';
import {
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
import { type AttributeValueType, defineAttributeField } from '@template/shared/attributes';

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

  describe('a rule over the stored columns', () => {
    it('finds numbers, dates, lists by the type of their items, and what is inside a json value', async () => {
      const { entity: organization } = await createOrganization();
      const { context: first } = await createOrganizationUser({}, { organization });
      const { context: second } = await createOrganizationUser({}, { organization });
      const define = (valueType: AttributeValueType) =>
        defineAttributeField({
          key: `test.${valueType}`,
          valueType,
          label: valueType,
          description: valueType,
        });
      const store = (userId: string, valueType: AttributeValueType, value: unknown) => {
        const definition = define(valueType);
        return createSetting({
          resourceModel: 'User',
          resourceUserId: userId,
          key: definition.key,
          ...encodeAttributeColumns('setting', definition.key, value, { definition }),
        });
      };
      await store(first.user.id, 'number', 5);
      await store(second.user.id, 'number', 25);
      await store(first.user.id, 'date', new Date('2026-12-01T00:00:00.000Z'));
      await store(second.user.id, 'date', new Date('2026-12-10T00:00:00.000Z'));
      await store(first.user.id, 'number[]', [10, 2, 10]);
      await store(second.user.id, 'number[]', [2]);
      await store(first.user.id, 'boolean[]', [true]);
      await store(second.user.id, 'text[]', ['true', '10']);
      await store(first.user.id, 'json', { startHour: 7, zone: { name: 'Europe/Paris' } });
      await store(second.user.id, 'json', { startHour: 22 });

      const usersWhere = async (valueType: AttributeValueType, rule: Condition) => {
        const key = { field: 'key', operator: Operator.equals, value: define(valueType).key };
        const plan = toPrisma({ all: [key, rule] }, { lens: lensFor('Setting') });
        const where = await executePrismaPlan(plan, db as never);
        const rows = await db.setting.findMany({ where: where as Prisma.SettingWhereInput });
        return rows.map((row) => row.resourceUserId);
      };
      const has = (value: string | number | boolean) => ({
        field: 'valueJsonArray',
        operator: Operator.contains,
        value,
      });
      const cases: [AttributeValueType, Condition, string][] = [
        ['number', { field: 'valueNumber', operator: Operator.between, value: [10, 90] }, 'second'],
        [
          'date',
          { field: 'valueDate', dateOperator: 'before', value: '2026-12-05T00:00:00.000Z' },
          'first',
        ],
        ['number[]', { all: [has(2), has(10)] }, 'first'],
        [
          'number[]',
          { field: 'valueJsonArray', operator: Operator.equals, value: [2, 10] },
          'first',
        ],
        ['boolean[]', has(true), 'first'],
        ['text[]', has('10'), 'second'],
        ['json', { field: 'valueJson.startHour', operator: Operator.equals, value: 22 }, 'second'],
        [
          'json',
          { field: 'valueJson.zone.name', operator: Operator.contains, value: 'Europe' },
          'first',
        ],
      ];
      const ids: Record<string, string> = { first: first.user.id, second: second.user.id };
      for (const [valueType, rule, user] of cases)
        expect(await usersWhere(valueType, rule)).toEqual([ids[user]]);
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
