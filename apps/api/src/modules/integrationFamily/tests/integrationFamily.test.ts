import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import type {
  Integration,
  IntegrationFamily,
  Organization,
  User,
} from '@template/db/generated/client/client';
import { Role } from '@template/db/generated/client/enums';
import {
  cleanupTouchedTables,
  createIntegration,
  createIntegrationFamily,
  createOrganizationUser,
  createUser,
} from '@template/db/test';
import { integrationRouter } from '#/modules/integration';
import { integrationFamilyRouter } from '#/modules/integrationFamily';
import { meRouter } from '#/modules/me';
import { organizationRouter } from '#/modules/organization';
import { createTestApp } from '#tests/createTestApp';
import { del, get, parseSuccessBody, patch, post } from '#tests/utils/request';

type IntegrationFamilyRead = IntegrationFamily & {
  integrations: Integration[];
  providers: string[];
};

describe('IntegrationFamily', () => {
  let fetch: ReturnType<typeof createTestApp>['fetch'];
  let db: ReturnType<typeof createTestApp>['db'];
  let user: User;
  let organization: Organization;

  const connect = async (path: string, body: Record<string, unknown>) => {
    const response = await fetch(post(path, { role: 'viewer', ...body }));
    return {
      response,
      body: response.ok ? (await parseSuccessBody<Integration>(response)).data : null,
    };
  };

  beforeEach(async () => {
    const { entity: organizationUser, context } = await createOrganizationUser({
      role: Role.admin,
    });
    user = context.user;
    organization = context.organization;
    const harness = createTestApp({
      mockUser: user,
      mockOrganizationUsers: [organizationUser],
      mount: [
        (app) => app.route('/api/v1/integration', integrationRouter),
        (app) => app.route('/api/v1/integrationFamily', integrationFamilyRouter),
        (app) => app.route('/api/v1/me', meRouter),
        (app) => app.route('/api/v1/organization', organizationRouter),
      ],
    });
    fetch = harness.fetch;
    db = harness.db;
  });

  afterEach(async () => {
    await cleanupTouchedTables(db);
  });

  describe('connecting a member', () => {
    it("joins the owner's one family for the catalog's family, creating it on first connect", async () => {
      const githubUser = await connect('/api/v1/me/integrations', {
        name: 'Me on GitHub',
        provider: 'githubUser',
      });
      const githubOrganization = await connect('/api/v1/me/integrations', {
        name: 'My GitHub org',
        provider: 'githubOrganization',
      });
      expect(githubUser.response.status).toBe(201);
      expect(githubOrganization.response.status).toBe(201);
      expect(githubUser.body?.integrationFamilyId).toBeTruthy();
      expect(githubOrganization.body?.integrationFamilyId).toBe(
        githubUser.body?.integrationFamilyId ?? '',
      );

      const families = await db.integrationFamily.findMany({ where: { userId: user.id } });
      expect(families).toHaveLength(1);
      expect(families[0]).toMatchObject({ integrationFamily: 'github', ownerModel: 'User' });
    });

    it('keeps one family per owner: an organization gets its own', async () => {
      const mine = await connect('/api/v1/me/integrations', { name: 'Drive', provider: 'drive' });
      const ours = await connect(`/api/v1/organization/${organization.id}/integrations`, {
        name: 'Team drive',
        provider: 'drive',
      });
      expect(ours.response.status).toBe(201);
      expect(ours.body?.integrationFamilyId).not.toBe(mine.body?.integrationFamilyId ?? '');
      const family = await db.integrationFamily.findUniqueOrThrow({
        where: { id: ours.body?.integrationFamilyId ?? '' },
      });
      expect(family).toMatchObject({
        ownerModel: 'Organization',
        organizationId: organization.id,
        integrationFamily: 'google',
      });
    });

    it('leaves a provider the catalog puts in no family out of every family', async () => {
      const slack = await connect('/api/v1/me/integrations', { name: 'Slack', provider: 'slack' });
      expect(slack.response.status).toBe(201);
      expect(slack.body?.integrationFamilyId).toBeNull();
    });

    it("refuses an integrationFamilyId on a catalog provider: its family is the catalog's", async () => {
      const { entity: family } = await createIntegrationFamily({
        ownerModel: 'User',
        userId: user.id,
      });
      const refused = await connect('/api/v1/me/integrations', {
        name: 'Drive',
        provider: 'drive',
        integrationFamilyId: family.id,
      });
      expect(refused.response.status).toBe(422);
    });

    it("lets a custom integration join its owner's family", async () => {
      const { entity: family } = await createIntegrationFamily({
        ownerModel: 'User',
        userId: user.id,
      });
      const custom = await connect('/api/v1/me/integrations', {
        name: 'Internal Google tool',
        integrationFamilyId: family.id,
      });
      expect(custom.response.status).toBe(201);
      expect(custom.body?.integrationFamilyId).toBe(family.id);
    });

    it("refuses a custom integration in another owner's family", async () => {
      const { entity: other } = await createUser();
      const { entity: family } = await createIntegrationFamily({
        ownerModel: 'User',
        userId: other.id,
      });
      const refused = await connect('/api/v1/me/integrations', {
        name: 'Borrowed',
        integrationFamilyId: family.id,
      });
      expect(refused.response.status).toBe(422);
    });

    it('refuses a family of a different owner kind at the database too', async () => {
      const { entity: family } = await createIntegrationFamily({
        ownerModel: 'Organization',
        organizationId: organization.id,
      });
      await expect(
        createIntegration({
          name: 'Mismatched',
          ownerModel: 'OrganizationUser',
          organizationId: organization.id,
          userId: user.id,
          integrationFamilyId: family.id,
        }),
      ).rejects.toThrow('same owner');
    });
  });

  describe('membership never changes', () => {
    it('refuses moving an integration to another family', async () => {
      const drive = await connect('/api/v1/me/integrations', { name: 'Drive', provider: 'drive' });
      const { entity: family } = await createIntegrationFamily({
        ownerModel: 'User',
        userId: user.id,
        integrationFamily: 'atlassian',
      });
      await expect(
        db.integration.update({
          where: { id: drive.body?.id ?? '' },
          data: { integrationFamilyId: family.id },
        }),
      ).rejects.toThrow();
      const refused = await fetch(
        patch(`/api/v1/integration/${drive.body?.id}`, { integrationFamilyId: family.id }),
      );
      const stored = await db.integration.findUniqueOrThrow({
        where: { id: drive.body?.id ?? '' },
      });
      expect(refused.status).toBe(422);
      expect(stored.integrationFamilyId).toBe(drive.body?.integrationFamilyId ?? '');
    });
  });

  describe('lifecycle', () => {
    it('removing a family removes its members; connecting a member again revives both', async () => {
      const drive = await connect('/api/v1/me/integrations', { name: 'Drive', provider: 'drive' });
      const familyId = drive.body?.integrationFamilyId ?? '';

      const removed = await fetch(del(`/api/v1/integrationFamily/${familyId}`));
      expect(removed.status).toBe(204);
      const tombstoned = await db.withDeleted(() =>
        db.integration.findUniqueOrThrow({ where: { id: drive.body?.id ?? '' } }),
      );
      expect(tombstoned.deletedAt).not.toBeNull();

      const again = await connect('/api/v1/me/integrations', {
        name: 'Drive 2',
        provider: 'drive',
      });
      expect(again.body?.integrationFamilyId).toBe(familyId);
      const revived = await db.integration.findUniqueOrThrow({
        where: { id: drive.body?.id ?? '' },
      });
      expect(revived.deletedAt).toBeNull();
    });

    it('removing a member leaves its family', async () => {
      const drive = await connect('/api/v1/me/integrations', { name: 'Drive', provider: 'drive' });
      await fetch(del(`/api/v1/integration/${drive.body?.id}`));
      const family = await db.integrationFamily.findUnique({
        where: { id: drive.body?.integrationFamilyId ?? '' },
      });
      expect(family?.deletedAt).toBeNull();
    });
  });

  describe('GET /integrationFamily/:id', () => {
    it("reads the family with its members and the catalog's products this app offers", async () => {
      const githubUser = await connect('/api/v1/me/integrations', {
        name: 'Me on GitHub',
        provider: 'githubUser',
      });
      const response = await fetch(
        get(`/api/v1/integrationFamily/${githubUser.body?.integrationFamilyId}`),
      );
      const { data } = await parseSuccessBody<IntegrationFamilyRead>(response);
      expect(response.status).toBe(200);
      expect(data.integrationFamily).toBe('github');
      expect(data.integrations.map((integration) => integration.id)).toEqual([
        githubUser.body?.id ?? '',
      ]);
      expect(data.providers).toEqual(['githubOrganization', 'githubUser']);
    });

    it("refuses another person's family", async () => {
      const { entity: other } = await createUser();
      const { entity: family } = await createIntegrationFamily({
        ownerModel: 'User',
        userId: other.id,
      });
      const response = await fetch(get(`/api/v1/integrationFamily/${family.id}`));
      expect(response.status).toBe(403);
    });

    it("refuses a plain member deleting the organization's family", async () => {
      const { entity: member, context } = await createOrganizationUser({ role: Role.member });
      const { entity: family } = await createIntegrationFamily({
        ownerModel: 'Organization',
        organizationId: context.organization.id,
      });
      const memberApp = createTestApp({
        mockUser: context.user,
        mockOrganizationUsers: [member],
        mount: [(app) => app.route('/api/v1/integrationFamily', integrationFamilyRouter)],
      });
      const read = await memberApp.fetch(get(`/api/v1/integrationFamily/${family.id}`));
      const removed = await memberApp.fetch(del(`/api/v1/integrationFamily/${family.id}`));
      expect(read.status).toBe(200);
      expect(removed.status).toBe(403);
    });
  });

  describe('settings', () => {
    it("lists the family's own tree, apart from its members' trees", async () => {
      const { entity: family } = await createIntegrationFamily({
        ownerModel: 'User',
        userId: user.id,
      });
      const listed = await fetch(get(`/api/v1/integrationFamily/${family.id}/settings`));
      const refused = await fetch(
        patch(`/api/v1/integrationFamily/${family.id}/settings`, [
          { key: 'general.defaultTimezone', value: 'UTC' },
        ]),
      );
      expect(listed.status).toBe(200);
      expect((await parseSuccessBody<unknown[]>(listed)).data).toEqual([]);
      expect(refused.status).toBe(422);
    });
  });
});
