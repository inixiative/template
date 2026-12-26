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
  nextFactorySequenceNumber,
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
import { del, get, parseErrorBody, parseSuccessBody, patch, post } from '#tests/utils/request';

describe('IntegrationFamily', () => {
  let fetch: ReturnType<typeof createTestApp>['fetch'];
  let db: ReturnType<typeof createTestApp>['db'];
  let user: User;
  let organization: Organization;

  const setUpFamily = async (
    path: string,
    key: IntegrationFamily['key'],
    name = `${key} ${nextFactorySequenceNumber()}`,
  ) => {
    const response = await fetch(post(path, { key, name }));
    expect(response.status).toBe(201);
    return (await parseSuccessBody<IntegrationFamily>(response)).data;
  };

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

  describe('setting up a family', () => {
    it('creates families under each owner, several of one key allowed', async () => {
      const first = await setUpFamily('/api/v1/me/integrationFamilies', 'github');
      const second = await setUpFamily('/api/v1/me/integrationFamilies', 'github');
      const ours = await setUpFamily(
        `/api/v1/organization/${organization.id}/integrationFamilies`,
        'google',
      );
      expect(first).toMatchObject({ key: 'github', ownerModel: 'User', userId: user.id });
      expect(second.id).not.toBe(first.id);
      expect(ours).toMatchObject({ ownerModel: 'Organization', organizationId: organization.id });

      const listed = await fetch(get('/api/v1/me/integrationFamilies'));
      const { data } = await parseSuccessBody<IntegrationFamily[]>(listed);
      expect(data.map((family) => family.id).sort()).toEqual([first.id, second.id].sort());
    });

    it('refuses setting up a family on an organization the caller does not manage', async () => {
      const { entity: member, context } = await createOrganizationUser({ role: Role.member });
      const memberApp = createTestApp({
        mockUser: context.user,
        mockOrganizationUsers: [member],
        mount: [(app) => app.route('/api/v1/organization', organizationRouter)],
      });
      const refused = await memberApp.fetch(
        post(`/api/v1/organization/${context.organization.id}/integrationFamilies`, {
          key: 'google',
          name: 'Google',
        }),
      );
      expect(refused.status).toBe(403);
    });
  });

  describe('names', () => {
    it("keeps a family's name unique among its owner's live families, and renames it", async () => {
      const first = await setUpFamily('/api/v1/me/integrationFamilies', 'github', 'Acme');
      const duplicate = await fetch(
        post('/api/v1/me/integrationFamilies', { key: 'google', name: 'Acme' }),
      );
      const elsewhere = await fetch(
        post(`/api/v1/organization/${organization.id}/integrationFamilies`, {
          key: 'github',
          name: 'Acme',
        }),
      );
      const unnamed = await fetch(post('/api/v1/me/integrationFamilies', { key: 'github' }));
      expect(duplicate.status).toBe(409);
      expect((await parseErrorBody(duplicate)).message).toBe(
        'A matching integration family already exists',
      );
      expect(elsewhere.status).toBe(201);
      expect(unnamed.status).toBe(422);

      const renamed = await fetch(
        patch(`/api/v1/integrationFamily/${first.id}`, { name: 'Acme org' }),
      );
      const { data } = await parseSuccessBody<IntegrationFamily>(renamed);
      expect(renamed.status).toBe(200);
      expect(data.name).toBe('Acme org');
      const keyChange = await fetch(
        patch(`/api/v1/integrationFamily/${first.id}`, { name: 'Acme', key: 'google' }),
      );
      expect(keyChange.status).toBe(422);

      await fetch(del(`/api/v1/integrationFamily/${first.id}`));
      await setUpFamily('/api/v1/me/integrationFamilies', 'github', 'Acme org');
    });

    it("refuses renaming another person's family", async () => {
      const { entity: other } = await createUser();
      const { entity: family } = await createIntegrationFamily({
        ownerModel: 'User',
        userId: other.id,
      });
      const refused = await fetch(
        patch(`/api/v1/integrationFamily/${family.id}`, { name: 'Mine' }),
      );
      expect(refused.status).toBe(403);
    });
  });

  describe('connecting a member', () => {
    it("attaches to the owner's only family of the provider's key", async () => {
      const github = await setUpFamily('/api/v1/me/integrationFamilies', 'github');
      const githubUser = await connect('/api/v1/me/integrations', {
        name: 'Me on GitHub',
        provider: 'githubUser',
      });
      const githubOrganization = await connect('/api/v1/me/integrations', {
        name: 'My GitHub org',
        provider: 'githubOrganization',
      });
      expect(githubUser.response.status).toBe(201);
      expect(githubUser.body?.integrationFamilyId).toBe(github.id);
      expect(githubOrganization.body?.integrationFamilyId).toBe(github.id);
    });

    it('asks which family when the owner has several of the key', async () => {
      await setUpFamily('/api/v1/me/integrationFamilies', 'github');
      const chosen = await setUpFamily('/api/v1/me/integrationFamilies', 'github');
      const unnamed = await connect('/api/v1/me/integrations', {
        name: 'Org',
        provider: 'githubOrganization',
      });
      const named = await connect('/api/v1/me/integrations', {
        name: 'Org',
        provider: 'githubOrganization',
        integrationFamilyId: chosen.id,
      });
      expect(unnamed.response.status).toBe(422);
      expect(await unnamed.response.text()).toContain('choose one with integrationFamilyId');
      expect(named.response.status).toBe(201);
      expect(named.body?.integrationFamilyId).toBe(chosen.id);
    });

    it('asks to set up a family first for a product that signs in through it', async () => {
      await setUpFamily(`/api/v1/organization/${organization.id}/integrationFamilies`, 'google');
      const refused = await connect('/api/v1/me/integrations', {
        name: 'Drive',
        provider: 'drive',
      });
      expect(refused.response.status).toBe(422);
      expect(await refused.response.text()).toContain('set up a google family');
    });

    it('creates the family for a grouping-only product when the owner has none, then reuses it', async () => {
      const jira = await connect('/api/v1/me/integrations', { name: 'Jira', provider: 'jira' });
      const confluence = await connect('/api/v1/me/integrations', {
        name: 'Confluence',
        provider: 'confluence',
      });
      expect(jira.response.status).toBe(201);
      expect(confluence.body?.integrationFamilyId).toBe(jira.body?.integrationFamilyId ?? '');
      const families = await db.integrationFamily.findMany({ where: { userId: user.id } });
      expect(families).toHaveLength(1);
      expect(families[0]).toMatchObject({
        key: 'atlassian',
        ownerModel: 'User',
        name: 'Atlassian',
      });
    });

    it("names an automatic family after the catalog family, de-duplicated among the owner's names", async () => {
      await setUpFamily('/api/v1/me/integrationFamilies', 'google', 'Atlassian');
      const jira = await connect('/api/v1/me/integrations', { name: 'Jira', provider: 'jira' });
      const family = await db.integrationFamily.findUniqueOrThrow({
        where: { id: jira.body?.integrationFamilyId ?? '' },
      });
      expect(family).toMatchObject({ key: 'atlassian', name: 'Atlassian 2' });
    });

    it('asks which family for a grouping-only product when the owner has several', async () => {
      await setUpFamily('/api/v1/me/integrationFamilies', 'atlassian');
      await setUpFamily('/api/v1/me/integrationFamilies', 'atlassian');
      const refused = await connect('/api/v1/me/integrations', { name: 'Jira', provider: 'jira' });
      expect(refused.response.status).toBe(422);
      expect(await refused.response.text()).toContain('choose one with integrationFamilyId');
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
      await expect(nested(theirs.id)).rejects.toThrow(
        "is not one of this owner's integration families",
      );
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
      ).rejects.toThrow("is not one of this owner's integration families");
    });
  });

  describe('a one-per-owner provider in a family', () => {
    beforeEach(() => {
      INTEGRATION_ONE_PER.jira = ['owner'];
    });
    afterEach(() => {
      delete INTEGRATION_ONE_PER.jira;
    });

    it('connecting it again keeps its family, even when the owner now has several', async () => {
      const first = await connect('/api/v1/me/integrations', { name: 'Jira', provider: 'jira' });
      const other = await setUpFamily('/api/v1/me/integrationFamilies', 'atlassian');
      const again = await connect('/api/v1/me/integrations', { name: 'Jira', provider: 'jira' });
      const moved = await connect('/api/v1/me/integrations', {
        name: 'Jira',
        provider: 'jira',
        integrationFamilyId: other.id,
      });
      expect(again.response.status).toBe(201);
      expect(again.body?.id).toBe(first.body?.id ?? '');
      expect(again.body?.integrationFamilyId).toBe(first.body?.integrationFamilyId ?? '');
      expect(moved.response.status).toBe(422);
      expect(await moved.response.text()).toContain('its family cannot change');
    });

    it('refuses reviving it while its family is removed', async () => {
      const first = await connect('/api/v1/me/integrations', { name: 'Jira', provider: 'jira' });
      await fetch(del(`/api/v1/integrationFamily/${first.body?.integrationFamilyId}`));
      const refused = await connect('/api/v1/me/integrations', { name: 'Jira', provider: 'jira' });
      expect(refused.response.status).toBe(422);
      expect(await refused.response.text()).toContain('is removed');
      const stored = await db.withDeleted(() =>
        db.integration.findUniqueOrThrow({ where: { id: first.body?.id ?? '' } }),
      );
      expect(stored.deletedAt).not.toBeNull();
    });
  });

  describe('membership never changes', () => {
    it('refuses moving an integration to another family', async () => {
      await setUpFamily('/api/v1/me/integrationFamilies', 'google');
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
    it('removing a family removes its members; reviving it revives them', async () => {
      const google = await setUpFamily('/api/v1/me/integrationFamilies', 'google');
      const drive = await connect('/api/v1/me/integrations', { name: 'Drive', provider: 'drive' });

      const removed = await fetch(del(`/api/v1/integrationFamily/${google.id}`));
      expect(removed.status).toBe(204);
      const tombstoned = await db.withDeleted(() =>
        db.integration.findUniqueOrThrow({ where: { id: drive.body?.id ?? '' } }),
      );
      expect(tombstoned.deletedAt).not.toBeNull();

      await db.withDeleted(() =>
        db.integrationFamily.update({ where: { id: google.id }, data: { deletedAt: null } }),
      );
      const revived = await db.integration.findUniqueOrThrow({
        where: { id: drive.body?.id ?? '' },
      });
      expect(revived.deletedAt).toBeNull();
    });

    it('removing a member leaves its family', async () => {
      const google = await setUpFamily('/api/v1/me/integrationFamilies', 'google');
      const drive = await connect('/api/v1/me/integrations', { name: 'Drive', provider: 'drive' });
      await fetch(del(`/api/v1/integration/${drive.body?.id}`));
      const family = await db.integrationFamily.findUnique({ where: { id: google.id } });
      expect(family?.deletedAt).toBeNull();
    });
  });

  describe('GET /integrationFamily/:id', () => {
    it('reads the family alone, never its members', async () => {
      const github = await setUpFamily('/api/v1/me/integrationFamilies', 'github');
      await connect('/api/v1/me/integrations', { name: 'Me on GitHub', provider: 'githubUser' });
      const response = await fetch(get(`/api/v1/integrationFamily/${github.id}`));
      const { data } = await parseSuccessBody<IntegrationFamily>(response);
      expect(response.status).toBe(200);
      expect(data.key).toBe('github');
      expect(data).not.toHaveProperty('integrations');
      expect(data).not.toHaveProperty('providers');
    });

    it('comes back with its integration from every route that returns one, or null', async () => {
      const google = await setUpFamily('/api/v1/me/integrationFamilies', 'google');
      const drive = await connect('/api/v1/me/integrations', { name: 'Drive', provider: 'drive' });
      const slack = await connect('/api/v1/me/integrations', { name: 'Slack', provider: 'slack' });
      const familyFrom = async (request: Request) =>
        (
          await parseSuccessBody<{ integrationFamily: IntegrationFamily | null }>(
            await fetch(request),
          )
        ).data.integrationFamily;
      const listed = await parseSuccessBody<
        (Integration & { integrationFamily: IntegrationFamily | null })[]
      >(await fetch(get('/api/v1/me/integrations')));

      expect(drive.body).toMatchObject({ integrationFamily: google });
      expect(await familyFrom(get(`/api/v1/integration/${drive.body?.id}`))).toEqual(google);
      expect(
        await familyFrom(patch(`/api/v1/integration/${drive.body?.id}`, { name: 'Our Drive' })),
      ).toEqual(google);
      expect(Object.fromEntries(listed.data.map((row) => [row.id, row.integrationFamily]))).toEqual(
        { [drive.body?.id ?? '']: google, [slack.body?.id ?? '']: null },
      );
    });

    it("lists a family's members through the owner's integrations route", async () => {
      await setUpFamily('/api/v1/me/integrationFamilies', 'github');
      const githubUser = await connect('/api/v1/me/integrations', {
        name: 'Me on GitHub',
        provider: 'githubUser',
      });
      await connect('/api/v1/me/integrations', { name: 'Slack', provider: 'slack' });
      const response = await fetch(
        get(
          `/api/v1/me/integrations?searchFields[integrationFamily][id][equals]=${githubUser.body?.integrationFamilyId}`,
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
