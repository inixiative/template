import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { fieldOf, hasModelColumn } from '@inixiative/field-map';
import { db } from '@template/db';
import { prismaMap } from '@template/db/generated/prismaMap';
import { cleanupTouchedTables, createIntegration, createOrganizationUser } from '@template/db/test';
import {
  clearImmutableFieldsCache,
  ImmutableFieldsOverrides,
  setImmutableFieldsCache,
} from '#/hooks/immutableFields/registry';

afterEach(async () => {
  await cleanupTouchedTables(db);
});

describe('immutableFields hook', () => {
  let userId: string;
  let orgId: string;
  let orgUserId: string;

  afterEach(() => {
    clearImmutableFieldsCache();
  });

  beforeEach(async () => {
    const { entity: orgUser } = await createOrganizationUser();
    userId = orgUser.userId;
    orgId = orgUser.organizationId;
    orgUserId = orgUser.id;
  });

  it('strips immutable FK fields from update', async () => {
    const result = await db.organizationUser.update({
      where: { id: orgUserId },
      data: {
        userId: 'should-strip',
        organizationId: 'should-strip',
        role: 'admin',
      },
    });

    expect(result.userId).toBe(userId);
    expect(result.organizationId).toBe(orgId);
    expect(result.role).toBe('admin');
  });

  it('strips immutable FK fields from updateManyAndReturn', async () => {
    await db.organizationUser.updateManyAndReturn({
      where: { id: orgUserId },
      data: {
        userId: 'should-strip',
        role: 'viewer',
      },
    });

    const result = await db.organizationUser.findUnique({ where: { id: orgUserId } });
    expect(result?.userId).toBe(userId);
    expect(result?.role).toBe('viewer');
  });

  it('strips immutable FK fields from upsert update path', async () => {
    const result = await db.organizationUser.upsert({
      where: { id: orgUserId },
      create: { userId, organizationId: orgId, role: 'member' },
      update: { userId: 'should-strip', organizationId: 'should-strip', role: 'member' },
    });

    expect(result.userId).toBe(userId);
    expect(result.organizationId).toBe(orgId);
    expect(result.role).toBe('member');
  });

  describe('overrides', () => {
    it('respects cache override - allows updating when field removed from cache', async () => {
      const { entity: testOrgUser } = await createOrganizationUser();
      const { entity: targetOrg } = await createOrganizationUser();

      setImmutableFieldsCache('OrganizationUser', ['userId']);

      const result = await db.organizationUser.update({
        where: { id: testOrgUser.id },
        data: { organizationId: targetOrg.organizationId },
      });

      expect(result.organizationId).toBe(targetOrg.organizationId);
    });

    it('respects cache override - strips additional fields added to cache', async () => {
      const { entity: testOrgUser } = await createOrganizationUser({ role: 'member' });

      setImmutableFieldsCache('OrganizationUser', ['userId', 'organizationId', 'role']);

      const result = await db.organizationUser.update({
        where: { id: testOrgUser.id },
        data: { role: 'owner' },
      });

      expect(result.role).toBe('member');
    });
  });

  it('names a column in every override, and a path only into a Json column on refuseOnceSet', () => {
    const misnamed = Object.entries(ImmutableFieldsOverrides).flatMap(
      ([model, { include = [], exclude = [], refuse = [], refuseOnceSet = [] }]) =>
        [
          ...[...include, ...exclude, ...refuse].filter(
            (field) => !hasModelColumn(prismaMap, model, field),
          ),
          ...refuseOnceSet.filter((path) => {
            const [field, ...keys] = path.split('.');
            if (!keys.length) return !hasModelColumn(prismaMap, model, field);
            const column = fieldOf(prismaMap, model, field);
            return column?.kind !== 'scalar' || column.type !== 'Json';
          }),
        ].map((entry) => `${model}.${entry}`),
    );

    expect(misnamed).toEqual([]);
  });

  describe('refuseOnceSet', () => {
    const CHANGE_REFUSED = 'Integration.configuration.url cannot change once set';

    it('lets a refuseOnceSet path be set once, and refuses changing or clearing it afterwards', async () => {
      const { entity: integration } = await createIntegration({
        ownerModel: 'User',
        userId,
        provider: 'archive',
        configuration: {},
      });
      const update = (data: Parameters<typeof db.integration.update>[0]['data']) =>
        db.integration.update({ where: { id: integration.id }, data });

      const set = await update({ configuration: { url: 'https://archive.example.com/team' } });
      expect(set.configuration).toEqual({ url: 'https://archive.example.com/team/' });

      const renamed = await update({ name: 'Renamed Archive' });
      expect(renamed.name).toBe('Renamed Archive');
      expect(renamed.configuration).toEqual({ url: 'https://archive.example.com/team/' });

      const same = await update({ configuration: { url: 'https://ARCHIVE.example.com/team//' } });
      expect(same.configuration).toEqual({ url: 'https://archive.example.com/team/' });

      await expect(
        update({ configuration: { url: 'https://other.example.com/team' } }),
      ).rejects.toThrow(CHANGE_REFUSED);
      await expect(
        update({ configuration: { url: 'https://archive.example.com/' } }),
      ).rejects.toThrow(CHANGE_REFUSED);
      await expect(update({ configuration: {} })).rejects.toThrow(CHANGE_REFUSED);

      await expect(
        db.integration.upsert({
          where: { id: integration.id },
          create: {
            name: 'Unused',
            provider: 'archive',
            ownerModel: integration.ownerModel,
            userId: integration.userId,
            configuration: { url: 'https://other.example.com' },
          },
          update: { configuration: { url: 'https://other.example.com' } },
        }),
      ).rejects.toThrow(CHANGE_REFUSED);

      await expect(
        db.integration.updateManyAndReturn({
          where: { id: integration.id },
          data: { configuration: { url: 'https://other.example.com' } },
        }),
      ).rejects.toThrow(CHANGE_REFUSED);

      const stored = await db.integration.findUniqueOrThrow({ where: { id: integration.id } });
      expect(stored.configuration).toEqual({ url: 'https://archive.example.com/team/' });
    });
  });
});
