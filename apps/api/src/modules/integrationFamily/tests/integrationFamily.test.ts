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
  createProject,
  createProjectIntegration,
  createUser,
} from '@template/db/test';
import { INTEGRATION_ONE_PER } from '@template/shared/integrations/integrationOnePer';
import { integrationRouter } from '#/modules/integration';
import { integrationFamilyRouter } from '#/modules/integrationFamily';
import {
  type IntegrationFamilyMemberRow,
  validateIntegrationFamilyMembership,
} from '#/modules/integrationFamily/validations/validateIntegrationFamilyMembership';
import { meRouter } from '#/modules/me';
import { organizationRouter } from '#/modules/organization';
import { createTestApp } from '#tests/createTestApp';
import { del, get, parseSuccessBody, patch, post } from '#tests/utils/request';

type IntegrationFamilyRead = IntegrationFamily & {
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
      expect(families[0]).toMatchObject({ key: 'github', ownerModel: 'User' });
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
        key: 'google',
      });
    });

    it('leaves a provider the catalog puts in no family out of every family', async () => {
      const slack = await connect('/api/v1/me/integrations', { name: 'Slack', provider: 'slack' });
      expect(slack.response.status).toBe(201);
      expect(slack.body?.integrationFamilyId).toBeNull();
    });

    it('refuses a catalog provider in a family the catalog does not name for it', async () => {
      const { entity: atlassian } = await createIntegrationFamily({
        ownerModel: 'User',
        userId: user.id,
        key: 'atlassian',
      });
      const drive = await connect('/api/v1/me/integrations', {
        name: 'Drive',
        provider: 'drive',
        integrationFamilyId: atlassian.id,
      });
      const slack = await connect('/api/v1/me/integrations', {
        name: 'Slack',
        provider: 'slack',
        integrationFamilyId: atlassian.id,
      });
      expect(drive.response.status).toBe(422);
      expect(slack.response.status).toBe(422);
    });

    it('accepts a catalog provider naming the family the catalog names', async () => {
      const { entity: google } = await createIntegrationFamily({
        ownerModel: 'User',
        userId: user.id,
        key: 'google',
      });
      const drive = await connect('/api/v1/me/integrations', {
        name: 'Drive',
        provider: 'drive',
        integrationFamilyId: google.id,
      });
      expect(drive.response.status).toBe(201);
      expect(drive.body?.integrationFamilyId).toBe(google.id);
    });

    it('checks a nested integrationFamily connect the same way', async () => {
      const { entity: other } = await createUser();
      const { entity: theirs } = await createIntegrationFamily({
        ownerModel: 'User',
        userId: other.id,
      });
      const { entity: mine } = await createIntegrationFamily({
        ownerModel: 'User',
        userId: user.id,
      });
      const nested = (integrationFamilyId: string, provider?: 'slack') =>
        validateIntegrationFamilyMembership([
          {
            name: 'Nested',
            provider,
            ownerModel: 'User',
            user: { connect: { id: user.id } },
            integrationFamily: { connect: { id: integrationFamilyId } },
          } as IntegrationFamilyMemberRow,
        ]);

      await expect(nested(mine.id)).resolves.toBeUndefined();
      await expect(nested(theirs.id)).rejects.toThrow('same owner');
      await expect(nested(mine.id, 'slack')).rejects.toThrow('catalog names');
      await expect(
        validateIntegrationFamilyMembership([
          {
            name: 'Nested create',
            ownerModel: 'User',
            userId: user.id,
            integrationFamily: { create: {} },
          },
        ]),
      ).rejects.toThrow('nested create');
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
        key: 'atlassian',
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

    describe('with a one-per-project provider', () => {
      beforeEach(() => {
        INTEGRATION_ONE_PER.drive = ['project'];
      });
      afterEach(() => {
        delete INTEGRATION_ONE_PER.drive;
      });

      it("reviving a family leaves a member's link removed when its project linked another since", async () => {
        const first = await connect('/api/v1/me/integrations', {
          name: 'Drive',
          provider: 'drive',
        });
        const familyId = first.body?.integrationFamilyId ?? '';
        const { entity: project } = await createProject({ ownerModel: 'User', userId: user.id });
        const { entity: oldLink } = await createProjectIntegration({
          projectId: project.id,
          integrationId: first.body?.id ?? '',
        });
        const { entity: untouchedProject } = await createProject({
          ownerModel: 'User',
          userId: user.id,
        });
        const { entity: untouchedLink } = await createProjectIntegration({
          projectId: untouchedProject.id,
          integrationId: first.body?.id ?? '',
        });

        await fetch(del(`/api/v1/integrationFamily/${familyId}`));
        const { entity: replacement } = await createIntegration({
          name: 'Drive elsewhere',
          provider: 'drive',
          ownerModel: 'User',
          userId: user.id,
        });
        const { entity: newLink } = await createProjectIntegration({
          projectId: project.id,
          integrationId: replacement.id,
        });

        await db.withDeleted(() =>
          db.integrationFamily.update({ where: { id: familyId }, data: { deletedAt: null } }),
        );
        const links = await db.withDeleted(() =>
          db.projectIntegration.findMany({
            where: { id: { in: [oldLink.id, newLink.id, untouchedLink.id] } },
          }),
        );
        const deletedAtOf = (id: string) => links.find((link) => link.id === id)?.deletedAt;
        const revivedMember = await db.integration.findUnique({
          where: { id: first.body?.id ?? '' },
        });
        expect(revivedMember?.deletedAt).toBeNull();
        expect(deletedAtOf(oldLink.id)).not.toBeNull();
        expect(deletedAtOf(newLink.id)).toBeNull();
        expect(deletedAtOf(untouchedLink.id)).toBeNull();
      });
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
    it("reads the family with the catalog's products this app offers, never its members", async () => {
      const githubUser = await connect('/api/v1/me/integrations', {
        name: 'Me on GitHub',
        provider: 'githubUser',
      });
      const response = await fetch(
        get(`/api/v1/integrationFamily/${githubUser.body?.integrationFamilyId}`),
      );
      const { data } = await parseSuccessBody<IntegrationFamilyRead>(response);
      expect(response.status).toBe(200);
      expect(data.key).toBe('github');
      expect(data).not.toHaveProperty('integrations');
      expect(data.providers).toEqual(['githubOrganization', 'githubUser']);
    });

    it("lists a family's members through the owner's integrations route", async () => {
      const githubUser = await connect('/api/v1/me/integrations', {
        name: 'Me on GitHub',
        provider: 'githubUser',
      });
      await connect('/api/v1/me/integrations', { name: 'Slack', provider: 'slack' });
      const response = await fetch(
        get(
          `/api/v1/me/integrations?searchFields[integrationFamilyId][equals]=${githubUser.body?.integrationFamilyId}`,
        ),
      );
      const { data } = await parseSuccessBody<Integration[]>(response);
      expect(data.map((integration) => integration.id)).toEqual([githubUser.body?.id ?? '']);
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
